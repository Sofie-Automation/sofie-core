import { z } from 'zod'
import _ from 'underscore'
import path from 'path'
import { type ReadStream, createReadStream, promises as fsp } from 'fs'
import { getHash, getRandomId, getRandomString } from '@sofie-automation/corelib/dist/lib'
import { unprotectString } from '@sofie-automation/corelib/dist/protectedString'
import { getCurrentTime } from '../../lib/lib.js'
import { logger } from '../../logging.js'
import type { Blueprint } from '@sofie-automation/corelib/dist/dataModel/Blueprint'
import {
	BlueprintManifestType,
	type IShowStyleConfigPreset,
	type SomeBlueprintManifest,
	type TranslationsBundle,
} from '@sofie-automation/blueprints-integration'
import { check } from '../../lib/check.js'
import type { NewBlueprintAPI } from '@sofie-automation/meteor-lib/dist/api/blueprint'
import type { ReplaceOptionalWithNullInMethodArguments } from '../../methods.js'
import { SYSTEM_ID } from '@sofie-automation/meteor-lib/dist/collections/CoreSystem'
import { parseVersion } from '../../systemStatus/semverUtils.js'
import { evalBlueprint } from './cache.js'
import { removeSystemStatus } from '../../systemStatus/systemStatus.js'
import { type MethodContext, MethodContextAPI } from '../methodContext.js'
import { generateTranslationBundleOriginId, upsertBundles } from '../translationsBundles.js'
import type { BlueprintId, ShowStyleBaseId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { Blueprints, CoreSystem, ShowStyleBases, ShowStyleVariants, Studios } from '../../collections/index.js'
import { fetchBlueprintLight, type BlueprintLight } from '../../serverOptimisations.js'
import { getSystemStorePath } from '../../coreSystem/index.js'
import type { DBShowStyleBase } from '@sofie-automation/corelib/dist/dataModel/ShowStyleBase'
import type { DBShowStyleVariant } from '@sofie-automation/corelib/dist/dataModel/ShowStyleVariant'
import type { DBStudio } from '@sofie-automation/corelib/dist/dataModel/Studio'
import type { UserPermissions } from '@sofie-automation/meteor-lib/dist/userPermissions'
import { assertConnectionHasOneOfPermissions, type RequestCredentials } from '../../security/auth.js'
import { blueprintsPerformDevelopmentMode } from './development.js'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import { isInTestMode } from '../../lib.js'
import { SofieError } from '@sofie-automation/corelib/dist/error'

const PERMISSIONS_FOR_MANAGE_BLUEPRINTS: Array<keyof UserPermissions> = ['configure']

export async function insertBlueprint(
	cred: RequestCredentials | null,
	type?: BlueprintManifestType,
	name?: string
): Promise<BlueprintId> {
	assertConnectionHasOneOfPermissions(cred, ...PERMISSIONS_FOR_MANAGE_BLUEPRINTS)

	return Blueprints.insertAsync({
		_id: getRandomId<BlueprintId>(),
		name: name || 'New Blueprint',
		hasCode: false,
		code: '',
		modified: getCurrentTime(),
		created: getCurrentTime(),

		blueprintId: '',
		blueprintType: type,

		databaseVersion: {
			system: undefined,
		},

		blueprintVersion: '',
		integrationVersion: '',
		TSRVersion: '',

		blueprintHash: getRandomString(),
		hasFixUpFunction: false,
	})
}
export async function removeBlueprint(methodContext: MethodContext, blueprintId: BlueprintId): Promise<void> {
	check(blueprintId, z.string())

	assertConnectionHasOneOfPermissions(methodContext.connection, ...PERMISSIONS_FOR_MANAGE_BLUEPRINTS)

	if (!blueprintId) throw new SofieError(404, `Blueprint id "${blueprintId}" was not found`)

	await Blueprints.removeAsync(blueprintId)
	removeSystemStatus('blueprintCompability_' + blueprintId)
}

export interface UploadBlueprintOptions {
	/** The display name of the blueprint. If not provided, the blueprintId will be used. This is only used when the blueprint is first uploaded */
	blueprintName?: string
	/** If true, the blueprint will replace an existing blueprint even if the blueprintId is different. */
	ignoreIdChange?: boolean
	/** If true, after uploading the blueprint, the config will be auto-applied and rundowns will be regenerated from cached ingest data */
	developmentMode?: boolean
}

export async function uploadBlueprint(
	cred: RequestCredentials,
	blueprintId: BlueprintId,
	body: string,
	options?: UploadBlueprintOptions
): Promise<Blueprint> {
	check(blueprintId, z.string())
	check(body, z.string())
	check(options?.blueprintName, z.string().nullish())

	assertConnectionHasOneOfPermissions(cred, ...PERMISSIONS_FOR_MANAGE_BLUEPRINTS)

	if (!isInTestMode()) logger.info(`Got blueprint '${blueprintId}'. ${body.length} bytes`)

	if (!blueprintId) throw new SofieError(400, `Blueprint id "${blueprintId}" is not valid`)
	const blueprint = await fetchBlueprintLight(blueprintId)

	return innerUploadBlueprint(blueprint, blueprintId, body, options)
}
export async function uploadBlueprintAsset(cred: RequestCredentials, fileId: string, body: string): Promise<void> {
	check(fileId, z.string())
	check(body, z.string())

	assertConnectionHasOneOfPermissions(cred, ...PERMISSIONS_FOR_MANAGE_BLUEPRINTS)

	const storePath = getSystemStorePath()
	const assetsDir = path.resolve(storePath, 'assets') + path.sep
	const assetPath = path.resolve(path.join(assetsDir, fileId))
	if (!assetPath.startsWith(assetsDir)) {
		throw new Error('Asset name outside of asset storage path')
	}

	// TODO: add access control here
	const data = Buffer.from(body, 'base64')
	logger.info(`Write ${data.length} bytes to ${assetPath} (storePath: ${storePath}, fileId: ${fileId})`)

	const assetDirPath = path.dirname(assetPath)

	await fsp.mkdir(assetDirPath, { recursive: true })
	await fsp.writeFile(assetPath, data)
}
export async function retrieveBlueprintAsset(_cred: RequestCredentials, fileId: string): Promise<ReadStream> {
	check(fileId, z.string())

	const storePath = getSystemStorePath()
	const assetsDir = path.resolve(storePath, 'assets') + path.sep
	const assetPath = path.resolve(path.join(assetsDir, fileId))
	if (!assetPath.startsWith(assetsDir)) {
		throw new Error('Requested asset outside of asset storage path')
	}

	const stream = createReadStream(assetPath)
	return new Promise((resolve, reject) => {
		stream.on('open', () => resolve(stream))
		stream.on('error', (err) => reject(err))
	})
}
/** Only to be called from internal functions */
export async function internalUploadBlueprint(
	blueprintId: BlueprintId,
	body: string,
	options?: UploadBlueprintOptions
): Promise<Blueprint> {
	const blueprint = await fetchBlueprintLight(blueprintId)

	return innerUploadBlueprint(blueprint, blueprintId, body, options)
}
async function innerUploadBlueprint(
	blueprint: BlueprintLight | undefined,
	blueprintId: BlueprintId,
	body: string,
	options?: UploadBlueprintOptions
): Promise<Blueprint> {
	const newBlueprint: Blueprint = {
		_id: blueprintId,
		name: blueprint ? blueprint.name : options?.blueprintName || unprotectString(blueprintId),
		created: blueprint ? blueprint.created : getCurrentTime(),
		code: body,
		hasCode: !!body,
		modified: getCurrentTime(),
		databaseVersion: blueprint
			? blueprint.databaseVersion
			: {
					system: undefined,
				},
		blueprintId: '',
		blueprintVersion: '',
		integrationVersion: '',
		TSRVersion: '',
		disableVersionChecks: false,
		blueprintType: undefined,
		// Content hash of the uploaded code so identical re-uploads keep the same hash, and any
		// code change (even with an unchanged semver blueprintVersion) is detectable.
		blueprintHash: body ? getHash(body) : getRandomString(),
		hasFixUpFunction: false,
	}

	let blueprintManifest: SomeBlueprintManifest | undefined
	try {
		blueprintManifest = evalBlueprint(newBlueprint)
	} catch (e) {
		logger.error(`Error evaluating Blueprint "${blueprintId}": "${stringifyError(e)}"`)

		throw new SofieError(400, `Error evaluating Blueprint "${blueprintId}": "${stringifyError(e)}"`)
	}

	if (!_.isObject(blueprintManifest))
		throw new SofieError(400, `Blueprint ${blueprintId} returned a manifest of type ${typeof blueprintManifest}`)

	if (!_.contains(_.values(BlueprintManifestType), blueprintManifest.blueprintType)) {
		throw new SofieError(
			400,
			`Blueprint ${blueprintId} returned a manifest of unknown blueprintType "${blueprintManifest.blueprintType}"`
		)
	}

	newBlueprint.blueprintId = blueprintManifest.blueprintId || ''
	newBlueprint.blueprintType = blueprintManifest.blueprintType
	newBlueprint.blueprintVersion = blueprintManifest.blueprintVersion
	newBlueprint.integrationVersion = blueprintManifest.integrationVersion
	newBlueprint.TSRVersion = blueprintManifest.TSRVersion

	if (blueprint && blueprint.blueprintType && blueprint.blueprintType !== newBlueprint.blueprintType) {
		throw new SofieError(
			400,
			`Cannot replace old blueprint (of type "${blueprint.blueprintType}") with new blueprint of type "${newBlueprint.blueprintType}"`
		)
	}
	if (blueprint && blueprint.blueprintId && blueprint.blueprintId !== newBlueprint.blueprintId) {
		if (options?.ignoreIdChange) {
			logger.warn(
				`Replacing blueprint "${newBlueprint._id}" ("${blueprint.blueprintId}") with new blueprint "${newBlueprint.blueprintId}"`
			)

			// Force reset migrations
			newBlueprint.databaseVersion = {
				system: undefined,
			}
		} else {
			throw new SofieError(
				422,
				`Cannot replace old blueprint "${newBlueprint._id}" ("${blueprint.blueprintId}") with new blueprint "${newBlueprint.blueprintId}"`
			)
		}
	}

	if (blueprintManifest.blueprintType === BlueprintManifestType.SHOWSTYLE) {
		newBlueprint.showStyleConfigSchema = blueprintManifest.showStyleConfigSchema
		newBlueprint.brandingConfigSchema = blueprintManifest.brandingConfigSchema
		newBlueprint.showStyleConfigPresets = blueprintManifest.configPresets
		newBlueprint.hasFixUpFunction = !!blueprintManifest.fixUpConfig
		newBlueprint.packageStatusMessages = blueprintManifest.packageStatusMessages
	} else if (blueprintManifest.blueprintType === BlueprintManifestType.STUDIO) {
		newBlueprint.studioConfigSchema = blueprintManifest.studioConfigSchema
		newBlueprint.studioConfigPresets = blueprintManifest.configPresets
		newBlueprint.hasFixUpFunction = !!blueprintManifest.fixUpConfig
	} else {
		newBlueprint.hasFixUpFunction = false
	}

	// Parse the versions, just to verify that the format is correct:
	parseVersion(blueprintManifest.blueprintVersion)
	parseVersion(blueprintManifest.integrationVersion)
	parseVersion(blueprintManifest.TSRVersion)

	await Blueprints.replaceAsync(newBlueprint)

	// check for translations on the manifest and store them if they exist
	if (
		'translations' in blueprintManifest &&
		(blueprintManifest.blueprintType === BlueprintManifestType.SHOWSTYLE ||
			blueprintManifest.blueprintType === BlueprintManifestType.STUDIO ||
			blueprintManifest.blueprintType === BlueprintManifestType.SYSTEM)
	) {
		// Because the translations is bundled as stringified JSON and that string has already been
		// converted back to object form together with the rest of the manifest at this point
		// the casting is actually necessary.
		// Note that the type has to be string in the manifest interfaces to allow attaching the
		// stringified JSON in the first place.
		const translations = (blueprintManifest as any).translations as TranslationsBundle[]
		await upsertBundles(translations, generateTranslationBundleOriginId(blueprintId, 'blueprints'))
	}

	// Ensure anywhere that uses this blueprint has their configPreset updated
	if (blueprintManifest.blueprintType === BlueprintManifestType.SHOWSTYLE) {
		await syncConfigPresetsToShowStyles(newBlueprint)
	} else if (blueprintManifest.blueprintType === BlueprintManifestType.STUDIO) {
		await syncConfigPresetsToStudios(newBlueprint)
	}

	// If in development mode, auto-apply any config and perform live reloading
	if (options?.developmentMode) {
		await blueprintsPerformDevelopmentMode(newBlueprint)
	}

	return newBlueprint
}

async function syncConfigPresetsToShowStyles(blueprint: Blueprint): Promise<void> {
	const showStyles = (await ShowStyleBases.findFetchAsync(
		{ blueprintId: blueprint._id },
		{
			projection: {
				_id: 1,
				blueprintConfigPresetId: 1,
			},
		}
	)) as Pick<DBShowStyleBase, '_id' | 'blueprintConfigPresetId'>[]

	const configPresets = blueprint.showStyleConfigPresets || {}

	const presetForShowStyle = new Map<ShowStyleBaseId, IShowStyleConfigPreset | undefined>()

	await Promise.all(
		showStyles.map(async (showStyle) => {
			const configPreset = showStyle.blueprintConfigPresetId
				? configPresets[showStyle.blueprintConfigPresetId]
				: undefined
			presetForShowStyle.set(showStyle._id, configPreset)

			return ShowStyleBases.updateAsync(showStyle._id, {
				$set: configPreset
					? {
							'blueprintConfigWithOverrides.defaults': configPreset.config,
							blueprintConfigPresetIdUnlinked: false,
						}
					: {
							blueprintConfigPresetIdUnlinked: true,
						},
			})
		})
	)

	const variants = (await ShowStyleVariants.findFetchAsync(
		{ showStyleBaseId: { $in: showStyles.map((s) => s._id) } },
		{
			projection: {
				_id: 1,
				showStyleBaseId: 1,
				blueprintConfigPresetId: 1,
			},
		}
	)) as Pick<DBShowStyleVariant, '_id' | 'blueprintConfigPresetId' | 'showStyleBaseId'>[]

	await Promise.all(
		variants.map(async (variant) => {
			const baseConfig = presetForShowStyle.get(variant.showStyleBaseId)
			const configPreset =
				baseConfig && variant.blueprintConfigPresetId
					? baseConfig.variants[variant.blueprintConfigPresetId]
					: undefined

			return ShowStyleVariants.updateAsync(variant._id, {
				$set: configPreset
					? {
							'blueprintConfigWithOverrides.defaults': configPreset.config,
							blueprintConfigPresetIdUnlinked: false,
						}
					: {
							blueprintConfigPresetIdUnlinked: true,
						},
			})
		})
	)
}
async function syncConfigPresetsToStudios(blueprint: Blueprint): Promise<void> {
	const studios = (await Studios.findFetchAsync(
		{ blueprintId: blueprint._id },
		{
			projection: {
				_id: 1,
				blueprintConfigPresetId: 1,
			},
		}
	)) as Pick<DBStudio, '_id' | 'blueprintConfigPresetId'>[]

	const configPresets = blueprint.studioConfigPresets || {}

	await Promise.all(
		studios.map(async (studio) => {
			const configPreset = studio.blueprintConfigPresetId
				? configPresets[studio.blueprintConfigPresetId]
				: undefined
			return Studios.updateAsync(studio._id, {
				$set: configPreset
					? {
							'blueprintConfigWithOverrides.defaults': configPreset.config,
							blueprintConfigPresetIdUnlinked: false,
						}
					: {
							blueprintConfigPresetIdUnlinked: true,
						},
			})
		})
	)
}

export async function assignSystemBlueprint(
	methodContext: MethodContext,
	blueprintId: BlueprintId | null
): Promise<void> {
	assertConnectionHasOneOfPermissions(methodContext.connection, ...PERMISSIONS_FOR_MANAGE_BLUEPRINTS)

	if (blueprintId !== undefined && blueprintId !== null) {
		check(blueprintId, z.string())

		const blueprint = await fetchBlueprintLight(blueprintId)
		if (!blueprint) throw new SofieError(404, 'Blueprint not found')

		if (blueprint.blueprintType !== BlueprintManifestType.SYSTEM)
			throw new SofieError(404, 'Blueprint not of type SYSTEM')

		await CoreSystem.updateAsync(SYSTEM_ID, {
			$set: {
				blueprintId: blueprintId,
			},
		})
	} else {
		await CoreSystem.updateAsync(SYSTEM_ID, {
			$unset: {
				blueprintId: 1,
			},
		})
	}
}

export class ServerBlueprintAPI
	extends MethodContextAPI
	implements ReplaceOptionalWithNullInMethodArguments<NewBlueprintAPI>
{
	async insertBlueprint(): Promise<BlueprintId> {
		return insertBlueprint(this.connection)
	}
	async removeBlueprint(blueprintId: BlueprintId): Promise<void> {
		return removeBlueprint(this, blueprintId)
	}
	async assignSystemBlueprint(blueprintId: BlueprintId | null): Promise<void> {
		return assignSystemBlueprint(this, blueprintId)
	}
}
