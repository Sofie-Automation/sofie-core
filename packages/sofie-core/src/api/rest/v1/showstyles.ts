import { UserError, UserErrorMessage, SofieError } from '@sofie-automation/corelib/dist/error'
import { z } from 'zod'
import {
	type APIBlueprintFixUpConfigMessage,
	type APIBlueprintValidateAndApplyConfigResult,
	type APIShowStyleBase,
	type APIShowStyleVariant,
	type ShowStyleBaseAction,
	ShowStyleBaseActionType,
	type ShowStylesRestAPI,
} from '../../../lib/rest/v1/index.js'
import { logger } from '../../../logging.js'
import type { APIFactory, APIRegisterHook, ServerAPIContext } from './types.js'
import type { ShowStyleBaseId, ShowStyleVariantId, BlueprintId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { protectString, unprotectString } from '@sofie-automation/corelib/dist/protectedString'
import { check, zPlainObject } from '../../../lib/check.js'
import { ClientAPI } from '@sofie-automation/meteor-lib/dist/api/client'
import {
	Blueprints,
	RundownPlaylists,
	Rundowns,
	ShowStyleBases,
	ShowStyleVariants,
} from '../../../collections/index.js'
import type { DBShowStyleBase } from '@sofie-automation/corelib/dist/dataModel/ShowStyleBase'
import {
	APIBlueprintFixUpConfigMessageFrom,
	APIShowStyleBaseFrom,
	APIShowStyleVariantFrom,
	showStyleBaseFrom,
	showStyleVariantFrom,
	validateAPIBlueprintConfigForShowStyle,
} from './typeConversion.js'
import type { Rundown } from '@sofie-automation/corelib/dist/dataModel/Rundown'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import {
	fixupConfigForShowStyleBase,
	isFixupConfigNeededForShowStyleBase,
	runUpgradeForShowStyleBase,
	validateConfigForShowStyleBase,
} from '../../../migration/upgrades/index.js'
import type { DBShowStyleVariant } from '@sofie-automation/corelib/dist/dataModel/ShowStyleVariant'
import { assertNever } from '@sofie-automation/corelib/dist/lib'
import {
	assertBlueprintConfigCanBeValidatedAndApplied,
	assertBlueprintConfigValidationPassed,
	assertBlueprintFixUpNeeded,
	checkValidation,
} from './index.js'
import {
	type ShowStyleBaseFields,
	showStyleFieldSpecifier,
} from '../../../publications/blueprintUpgradeStatus/reactiveContentCache.js'
import type { Blueprint } from '@sofie-automation/corelib/dist/dataModel/Blueprint'
import { BlueprintManifestType } from '@sofie-automation/blueprints-integration'
import type { DDPClientConnection } from '../../../ddp-server/types.js'
import { createKeyedLock } from './keyedLock.js'

/**
 * Ensures that config writes, validation and upgrades for the same ShowStyleBase don't interleave.
 * Otherwise an apply could run an upgrade with a config that is about to be rejected and rolled back.
 */
const runWithShowStyleBaseConfigLock = createKeyedLock<ShowStyleBaseId>()

/**
 * Throws a 412 if any Rundown using the ShowStyleBase is in an active Playlist.
 */
async function assertShowStyleBaseNotInActivePlaylist(showStyleBaseId: ShowStyleBaseId, verb: string): Promise<void> {
	const rundowns = (await Rundowns.findFetchAsync({ showStyleBaseId }, { projection: { playlistId: 1 } })) as Array<
		Pick<Rundown, 'playlistId'>
	>
	const playlists = (await RundownPlaylists.findFetchAsync(
		{ _id: { $in: rundowns.map((r) => r.playlistId) } },
		{
			projection: {
				activationId: 1,
			},
		}
	)) as Array<Pick<DBRundownPlaylist, 'activationId'>>
	if (playlists.some((playlist) => playlist.activationId !== undefined)) {
		throw new SofieError(
			412,
			`Cannot ${verb} ShowStyleBase ${showStyleBaseId} as it is in use by an active Playlist`
		)
	}
}

/**
 * Validate the stored config of a ShowStyleBase.
 * If validation fails, the previous document is restored (or a newly created one is removed),
 * so that a rejected config is not left stored for a later upgrade to apply.
 * If the blueprint requires a fix-up first, the config is kept but can't be validated or upgraded yet.
 * The client then has to run the fix-up and apply the config.
 * @returns whether the config was validated, and can be upgraded
 */
async function validateOrRollbackShowStyleBase(
	method: string,
	showStyleBaseId: ShowStyleBaseId,
	previousShowStyleBase: DBShowStyleBase | undefined
): Promise<boolean> {
	try {
		if (await isFixupConfigNeededForShowStyleBase(showStyleBaseId)) return false

		const validation = await validateConfigForShowStyleBase(showStyleBaseId)
		checkValidation(method, validation.messages)
		return true
	} catch (e) {
		if (previousShowStyleBase) {
			await ShowStyleBases.replaceAsync(previousShowStyleBase)
		} else {
			await ShowStyleBases.removeAsync(showStyleBaseId)
		}
		throw e
	}
}

/**
 * Throws a 400 if the variant body names a different ShowStyleBase than the route.
 * The variant is stored under the body's ShowStyleBase, but its config is converted with the route's blueprint.
 */
function assertVariantBelongsToShowStyleBase(
	apiShowStyleVariant: APIShowStyleVariant,
	showStyleBaseId: ShowStyleBaseId
): void {
	if (apiShowStyleVariant.showStyleBaseId !== unprotectString(showStyleBaseId)) {
		throw new SofieError(
			400,
			`ShowStyleVariant showStyleBaseId "${apiShowStyleVariant.showStyleBaseId}" does not match ShowStyleBase ${showStyleBaseId}`
		)
	}
}

class ShowStylesServerAPI implements ShowStylesRestAPI {
	async getShowStyleBases(
		_connection: DDPClientConnection,
		_event: string
	): Promise<ClientAPI.ClientResponse<Array<{ id: string }>>> {
		const showStyleBases = (await ShowStyleBases.findFetchAsync({}, { projection: { _id: 1 } })) as Array<
			Pick<DBShowStyleBase, '_id'>
		>
		return ClientAPI.responseSuccess(showStyleBases.map((base) => ({ id: unprotectString(base._id) })))
	}

	async addShowStyleBase(
		_connection: DDPClientConnection,
		_event: string,
		apiShowStyleBase: APIShowStyleBase
	): Promise<ClientAPI.ClientResponse<string>> {
		const blueprintConfigValidation = await validateAPIBlueprintConfigForShowStyle(
			apiShowStyleBase,
			protectString<BlueprintId>(apiShowStyleBase.blueprintId)
		)
		checkValidation(`addShowStyleBase`, blueprintConfigValidation)

		const showStyle = await showStyleBaseFrom(apiShowStyleBase)
		if (!showStyle) throw new SofieError(400, `Invalid ShowStyleBase`)
		const showStyleId = showStyle._id
		await ShowStyleBases.insertAsync(showStyle)

		return ClientAPI.responseSuccess(unprotectString(showStyleId), 200)
	}

	async getShowStyleBase(
		_connection: DDPClientConnection,
		_event: string,
		showStyleBaseId: ShowStyleBaseId
	): Promise<ClientAPI.ClientResponse<APIShowStyleBase>> {
		const showStyleBase = await ShowStyleBases.findOneAsync(showStyleBaseId)
		if (!showStyleBase) throw new SofieError(404, `ShowStyleBase ${showStyleBaseId} does not exist`)

		return ClientAPI.responseSuccess(await APIShowStyleBaseFrom(showStyleBase))
	}

	async addOrUpdateShowStyleBase(
		_connection: DDPClientConnection,
		_event: string,
		showStyleBaseId: ShowStyleBaseId,
		apiShowStyleBase: APIShowStyleBase
	): Promise<ClientAPI.ClientResponse<void>> {
		const blueprintConfigValidation = await validateAPIBlueprintConfigForShowStyle(
			apiShowStyleBase,
			protectString<BlueprintId>(apiShowStyleBase.blueprintId)
		)
		checkValidation(`addOrUpdateShowStyleBase ${showStyleBaseId}`, blueprintConfigValidation)

		return runWithShowStyleBaseConfigLock(showStyleBaseId, async () => {
			const existingShowStyle = await ShowStyleBases.findOneAsync(showStyleBaseId)
			if (existingShowStyle) await assertShowStyleBaseNotInActivePlaylist(showStyleBaseId, 'update')

			const showStyle = await showStyleBaseFrom(apiShowStyleBase, showStyleBaseId)
			if (!showStyle) throw new SofieError(400, `Invalid ShowStyleBase`)

			await ShowStyleBases.replaceAsync(showStyle)

			// wait for the upsert to complete before validation and upgrade read from the showStyleBases collection
			await new Promise<void>((resolve) => setTimeout(() => resolve(), 200))

			const validated = await validateOrRollbackShowStyleBase(
				`addOrUpdateShowStyleBase ${showStyleBaseId}`,
				showStyleBaseId,
				existingShowStyle
			)
			if (validated) await runUpgradeForShowStyleBase(showStyleBaseId)

			return ClientAPI.responseSuccess(undefined)
		})
	}

	async getShowStyleConfig(
		_connection: DDPClientConnection,
		_event: string,
		showStyleBaseId: ShowStyleBaseId
	): Promise<ClientAPI.ClientResponse<object>> {
		const showStyleBase = await ShowStyleBases.findOneAsync(showStyleBaseId)
		if (!showStyleBase) throw new SofieError(404, `ShowStyleBase ${showStyleBaseId} does not exist`)

		return ClientAPI.responseSuccess((await APIShowStyleBaseFrom(showStyleBase)).config)
	}

	async updateShowStyleConfig(
		_connection: DDPClientConnection,
		_event: string,
		showStyleBaseId: ShowStyleBaseId,
		config: object
	): Promise<ClientAPI.ClientResponse<void>> {
		return runWithShowStyleBaseConfigLock(showStyleBaseId, async () => {
			const existingShowStyleBase = await ShowStyleBases.findOneAsync(showStyleBaseId)
			if (!existingShowStyleBase) throw new SofieError(404, `ShowStyleBase ${showStyleBaseId} not found`)
			await assertShowStyleBaseNotInActivePlaylist(showStyleBaseId, 'update')

			const apiShowStyleBase = await APIShowStyleBaseFrom(existingShowStyleBase)
			apiShowStyleBase.config = config

			const blueprintConfigValidation = await validateAPIBlueprintConfigForShowStyle(
				apiShowStyleBase,
				protectString<BlueprintId>(apiShowStyleBase.blueprintId)
			)
			checkValidation(`updateShowStyleConfig ${showStyleBaseId}`, blueprintConfigValidation)

			const showStyle = await showStyleBaseFrom(apiShowStyleBase, showStyleBaseId)
			if (!showStyle) throw new SofieError(400, `Invalid ShowStyleBase`)

			await ShowStyleBases.replaceAsync(showStyle)

			// wait for the upsert to complete before validation and upgrade read from the showStyleBases collection
			await new Promise<void>((resolve) => setTimeout(() => resolve(), 200))

			const validated = await validateOrRollbackShowStyleBase(
				`updateShowStyleConfig ${showStyleBaseId}`,
				showStyleBaseId,
				existingShowStyleBase
			)
			if (validated) await runUpgradeForShowStyleBase(showStyleBaseId)

			return ClientAPI.responseSuccess(undefined)
		})
	}

	async fixupShowStyleConfig(
		_connection: DDPClientConnection,
		_event: string,
		showStyleBaseId: ShowStyleBaseId
	): Promise<ClientAPI.ClientResponse<APIBlueprintFixUpConfigMessage[]>> {
		return runWithShowStyleBaseConfigLock(showStyleBaseId, async () => {
			const showStyleBase = (await ShowStyleBases.findOneAsync(showStyleBaseId, {
				projection: { blueprintId: 1, lastBlueprintFixUpHash: 1 },
			})) as Pick<DBShowStyleBase, 'blueprintId' | 'lastBlueprintFixUpHash'> | undefined
			if (!showStyleBase)
				throw UserError.from(
					new Error(`ShowStyleBase ${showStyleBaseId} not found`),
					UserErrorMessage.ShowStyleBaseNotFound,
					undefined,
					404
				)

			await assertShowStyleBaseNotInActivePlaylist(showStyleBaseId, 'fix up')

			const blueprint = showStyleBase.blueprintId
				? ((await Blueprints.findOneAsync(
						{ _id: showStyleBase.blueprintId, blueprintType: BlueprintManifestType.SHOWSTYLE },
						{ projection: { _id: 1, blueprintHash: 1, hasFixUpFunction: 1 } }
					)) as Pick<Blueprint, '_id' | 'blueprintHash' | 'hasFixUpFunction'> | undefined)
				: undefined
			if (!blueprint)
				throw UserError.from(
					new Error(`ShowStyleBase ${showStyleBaseId} does not have a valid blueprint`),
					UserErrorMessage.BlueprintNotFound,
					undefined,
					412
				)

			assertBlueprintFixUpNeeded(showStyleBase.lastBlueprintFixUpHash, blueprint)

			const messages = await fixupConfigForShowStyleBase(showStyleBaseId)

			return ClientAPI.responseSuccess(messages.map(APIBlueprintFixUpConfigMessageFrom))
		})
	}

	async applyShowStyleConfig(
		_connection: DDPClientConnection,
		_event: string,
		showStyleBaseId: ShowStyleBaseId
	): Promise<ClientAPI.ClientResponse<APIBlueprintValidateAndApplyConfigResult>> {
		return runWithShowStyleBaseConfigLock(showStyleBaseId, async () => {
			const showStyleBase = (await ShowStyleBases.findOneAsync(showStyleBaseId, {
				projection: showStyleFieldSpecifier,
			})) as Pick<DBShowStyleBase, ShowStyleBaseFields> | undefined
			if (!showStyleBase)
				throw UserError.from(
					new Error(`ShowStyleBase ${showStyleBaseId} not found`),
					UserErrorMessage.ShowStyleBaseNotFound,
					undefined,
					404
				)

			await assertShowStyleBaseNotInActivePlaylist(showStyleBaseId, 'apply config for')

			const blueprint = showStyleBase.blueprintId
				? await Blueprints.findOneAsync({
						_id: showStyleBase.blueprintId,
						blueprintType: BlueprintManifestType.SHOWSTYLE,
					})
				: undefined
			const changes = assertBlueprintConfigCanBeValidatedAndApplied(showStyleBase, blueprint, {
				configPresets: blueprint?.showStyleConfigPresets,
				configSchema: blueprint?.showStyleConfigSchema,
			})

			const messages = assertBlueprintConfigValidationPassed(
				await validateConfigForShowStyleBase(showStyleBaseId)
			)
			await runUpgradeForShowStyleBase(showStyleBaseId)

			return ClientAPI.responseSuccess({ changes, messages })
		})
	}

	async deleteShowStyleBase(
		_connection: DDPClientConnection,
		_event: string,
		showStyleBaseId: ShowStyleBaseId
	): Promise<ClientAPI.ClientResponse<void>> {
		return runWithShowStyleBaseConfigLock(showStyleBaseId, async () => {
			await assertShowStyleBaseNotInActivePlaylist(showStyleBaseId, 'delete')

			await ShowStyleBases.removeAsync(showStyleBaseId)
			return ClientAPI.responseSuccess(undefined)
		})
	}

	async getShowStyleVariants(
		_connection: DDPClientConnection,
		_event: string,
		showStyleBaseId: ShowStyleBaseId
	): Promise<ClientAPI.ClientResponse<Array<{ id: string }>>> {
		const showStyleBase = await ShowStyleBases.findOneAsync(showStyleBaseId)
		if (!showStyleBase) throw new SofieError(404, `ShowStyleBase ${showStyleBaseId} not found`)

		const showStyleVariants = (await ShowStyleVariants.findFetchAsync(
			{ showStyleBaseId },
			{ projection: { _id: 1 } }
		)) as Array<Pick<DBShowStyleVariant, '_id'>>

		return ClientAPI.responseSuccess(showStyleVariants.map((variant) => ({ id: unprotectString(variant._id) })))
	}

	async addShowStyleVariant(
		_connection: DDPClientConnection,
		_event: string,
		showStyleBaseId: ShowStyleBaseId,
		showStyleVariant: APIShowStyleVariant
	): Promise<ClientAPI.ClientResponse<string>> {
		const showStyleBase = await ShowStyleBases.findOneAsync(showStyleBaseId)
		if (!showStyleBase) throw new SofieError(404, `ShowStyleBase ${showStyleBaseId} not found`)
		assertVariantBelongsToShowStyleBase(showStyleVariant, showStyleBaseId)

		const variant = await showStyleVariantFrom(showStyleVariant, showStyleBase.blueprintId)
		if (!variant) throw new SofieError(400, `Invalid ShowStyleVariant`)

		const variantId = variant._id
		await ShowStyleVariants.insertAsync(variant)

		return ClientAPI.responseSuccess(unprotectString(variantId), 200)
	}

	async getShowStyleVariant(
		_connection: DDPClientConnection,
		_event: string,
		showStyleBaseId: ShowStyleBaseId,
		showStyleVariantId: ShowStyleVariantId
	): Promise<ClientAPI.ClientResponse<APIShowStyleVariant>> {
		const showStyleBase = await ShowStyleBases.findOneAsync(showStyleBaseId)
		if (!showStyleBase) throw new SofieError(404, `ShowStyleBase ${showStyleBaseId} not found`)

		const variant = await ShowStyleVariants.findOneAsync(showStyleVariantId)
		if (!variant) throw new SofieError(404, `ShowStyleVariant ${showStyleVariantId} not found`)

		return ClientAPI.responseSuccess(await APIShowStyleVariantFrom(showStyleBase, variant))
	}

	async addOrUpdateShowStyleVariant(
		_connection: DDPClientConnection,
		_event: string,
		showStyleBaseId: ShowStyleBaseId,
		showStyleVariantId: ShowStyleVariantId,
		apiShowStyleVariant: APIShowStyleVariant
	): Promise<ClientAPI.ClientResponse<void>> {
		const showStyleBase = await ShowStyleBases.findOneAsync(showStyleBaseId)
		if (!showStyleBase) throw new SofieError(404, `ShowStyleBase ${showStyleBaseId} does not exist`)
		assertVariantBelongsToShowStyleBase(apiShowStyleVariant, showStyleBaseId)

		const blueprintConfigValidation = await validateAPIBlueprintConfigForShowStyle(
			apiShowStyleVariant,
			showStyleBase.blueprintId
		)
		checkValidation(`addOrUpdateShowStyleVariant ${showStyleVariantId}`, blueprintConfigValidation)

		const showStyle = await showStyleVariantFrom(apiShowStyleVariant, showStyleBase.blueprintId, showStyleVariantId)
		if (!showStyle) throw new SofieError(400, `Invalid ShowStyleVariant`)

		const existingShowStyle = await ShowStyleVariants.findOneAsync(showStyleVariantId)
		if (existingShowStyle) {
			const rundowns = (await Rundowns.findFetchAsync(
				{ showStyleVariantId },
				{ projection: { playlistId: 1 } }
			)) as Array<Pick<Rundown, 'playlistId'>>
			const playlists = (await RundownPlaylists.findFetchAsync(
				{ _id: { $in: rundowns.map((r) => r.playlistId) } },
				{
					projection: {
						activationId: 1,
					},
				}
			)) as Array<Pick<DBRundownPlaylist, 'activationId'>>
			if (playlists.some((playlist) => playlist.activationId !== undefined)) {
				throw new SofieError(
					412,
					`Cannot update ShowStyleVariant ${showStyleVariantId} as it is in use by an active Playlist`
				)
			}
		}

		await ShowStyleVariants.replaceAsync(showStyle)
		return ClientAPI.responseSuccess(undefined, 200)
	}

	async deleteShowStyleVariant(
		_connection: DDPClientConnection,
		_event: string,
		showStyleBaseId: ShowStyleBaseId,
		showStyleVariantId: ShowStyleVariantId
	): Promise<ClientAPI.ClientResponse<void>> {
		const showStyleBase = await ShowStyleBases.findOneAsync(showStyleBaseId)
		if (!showStyleBase) throw new SofieError(404, `ShowStyleBase ${showStyleBaseId} does not exist`)

		const rundowns = (await Rundowns.findFetchAsync(
			{ showStyleVariantId },
			{ projection: { playlistId: 1 } }
		)) as Array<Pick<Rundown, 'playlistId'>>
		const playlists = (await RundownPlaylists.findFetchAsync(
			{ _id: { $in: rundowns.map((r) => r.playlistId) } },
			{
				projection: {
					activationId: 1,
				},
			}
		)) as Array<Pick<DBRundownPlaylist, 'activationId'>>
		if (playlists.some((playlist) => playlist.activationId !== undefined)) {
			throw new SofieError(
				412,
				`Cannot delete ShowStyleVariant ${showStyleVariantId} as it is in use by an active Playlist`
			)
		}

		await ShowStyleVariants.removeAsync(showStyleVariantId)
		return ClientAPI.responseSuccess(undefined, 200)
	}

	async showStyleBaseAction(
		_connection: DDPClientConnection,
		_event: string,
		showStyleBaseId: ShowStyleBaseId,
		action: ShowStyleBaseAction
	): Promise<ClientAPI.ClientResponse<void>> {
		switch (action.type) {
			case ShowStyleBaseActionType.BLUEPRINT_UPGRADE:
				return ClientAPI.responseSuccess(await runUpgradeForShowStyleBase(showStyleBaseId))
			default:
				assertNever(action.type)
				throw new SofieError(400, `Invalid action type`)
		}
	}
}

class ShowStylesAPIFactory implements APIFactory<ShowStylesRestAPI> {
	createServerAPI(_context: ServerAPIContext): ShowStylesRestAPI {
		return new ShowStylesServerAPI()
	}
}

export function registerRoutes(registerRoute: APIRegisterHook<ShowStylesRestAPI>): void {
	const showStylesAPIFactory = new ShowStylesAPIFactory()

	registerRoute<never, never, Array<{ id: string }>>(
		'get',
		'/showstyles',
		new Map(),
		showStylesAPIFactory,
		async (serverAPI, connection, event, _params, _body) => {
			logger.info(`API GET: ShowStyleBases`)
			return await serverAPI.getShowStyleBases(connection, event)
		}
	)

	registerRoute<never, APIShowStyleBase, string>(
		'post',
		'/showstyles',
		new Map([[400, [UserErrorMessage.BlueprintNotFound]]]),
		showStylesAPIFactory,
		async (serverAPI, connection, event, _params, body) => {
			logger.info(`API POST: Add ShowStyleBase ${body.name}`)
			return await serverAPI.addShowStyleBase(connection, event, body)
		}
	)

	registerRoute<{ showStyleBaseId: ShowStyleBaseId }, never, APIShowStyleBase>(
		'get',
		'/showstyles/:showStyleBaseId',
		new Map([[404, [UserErrorMessage.BlueprintNotFound]]]),
		showStylesAPIFactory,
		async (serverAPI, connection, event, params, _body) => {
			logger.info(`API GET: ShowStyleBase ${params.showStyleBaseId}`)
			return await serverAPI.getShowStyleBase(connection, event, params.showStyleBaseId)
		}
	)

	registerRoute<{ showStyleBaseId: string }, APIShowStyleBase, void>(
		'put',
		'/showstyles/:showStyleBaseId',
		new Map([
			[400, [UserErrorMessage.BlueprintNotFound]],
			[409, [UserErrorMessage.ValidationFailed]],
			[412, [UserErrorMessage.RundownAlreadyActive]],
		]),
		showStylesAPIFactory,
		async (serverAPI, connection, event, params, body) => {
			const showStyleBaseId = protectString<ShowStyleBaseId>(params.showStyleBaseId)
			logger.info(`API PUT: Add or Update ShowStyleBase ${showStyleBaseId}`)

			check(showStyleBaseId, z.string())
			return await serverAPI.addOrUpdateShowStyleBase(connection, event, showStyleBaseId, body)
		}
	)

	registerRoute<{ showStyleBaseId: string }, never, object>(
		'get',
		'/showstyles/:showStyleBaseId/config',
		new Map([[404, [UserErrorMessage.ShowStyleBaseNotFound]]]),
		showStylesAPIFactory,
		async (serverAPI, connection, event, params, _) => {
			const showStyleBaseId = protectString<ShowStyleBaseId>(params.showStyleBaseId)
			logger.info(`API GET: ShowStyleBase config ${showStyleBaseId}`)

			check(showStyleBaseId, z.string())
			return await serverAPI.getShowStyleConfig(connection, event, showStyleBaseId)
		}
	)

	registerRoute<{ showStyleBaseId: string }, object, void>(
		'put',
		'/showstyles/:showStyleBaseId/config',
		new Map([
			[404, [UserErrorMessage.ShowStyleBaseNotFound]],
			[409, [UserErrorMessage.ValidationFailed]],
		]),
		showStylesAPIFactory,
		async (serverAPI, connection, event, params, body) => {
			const showStyleBaseId = protectString<ShowStyleBaseId>(params.showStyleBaseId)
			logger.info(`API PUT: Update ShowStyleBase config ${showStyleBaseId}`)

			check(showStyleBaseId, z.string())
			return await serverAPI.updateShowStyleConfig(connection, event, showStyleBaseId, body)
		}
	)

	registerRoute<{ showStyleBaseId: string }, never, APIBlueprintFixUpConfigMessage[]>(
		'post',
		'/showstyles/:showStyleBaseId/config/fixup',
		new Map([
			[404, [UserErrorMessage.ShowStyleBaseNotFound]],
			[412, [UserErrorMessage.RundownAlreadyActive]],
		]),
		showStylesAPIFactory,
		async (serverAPI, connection, event, params, _) => {
			const showStyleBaseId = protectString<ShowStyleBaseId>(params.showStyleBaseId)
			logger.info(`API POST: Fix up ShowStyleBase config ${showStyleBaseId}`)

			check(showStyleBaseId, z.string())
			return await serverAPI.fixupShowStyleConfig(connection, event, showStyleBaseId)
		}
	)

	registerRoute<{ showStyleBaseId: string }, never, APIBlueprintValidateAndApplyConfigResult>(
		'post',
		'/showstyles/:showStyleBaseId/config/apply',
		new Map([
			[404, [UserErrorMessage.ShowStyleBaseNotFound]],
			[412, [UserErrorMessage.RundownAlreadyActive]],
		]),
		showStylesAPIFactory,
		async (serverAPI, connection, event, params, _) => {
			const showStyleBaseId = protectString<ShowStyleBaseId>(params.showStyleBaseId)
			logger.info(`API POST: Validate and apply ShowStyleBase config ${showStyleBaseId}`)

			check(showStyleBaseId, z.string())
			return await serverAPI.applyShowStyleConfig(connection, event, showStyleBaseId)
		}
	)

	registerRoute<{ showStyleBaseId: string }, never, void>(
		'delete',
		'/showstyles/:showStyleBaseId',
		new Map([[412, [UserErrorMessage.RundownAlreadyActive]]]),
		showStylesAPIFactory,
		async (serverAPI, connection, event, params, _body) => {
			const showStyleBaseId = protectString<ShowStyleBaseId>(params.showStyleBaseId)
			logger.info(`API DELETE: ShowStyleBase ${showStyleBaseId}`)

			check(showStyleBaseId, z.string())
			return await serverAPI.deleteShowStyleBase(connection, event, showStyleBaseId)
		}
	)

	registerRoute<{ showStyleBaseId: string }, never, Array<{ id: string }>>(
		'get',
		'/showstyles/:showStyleBaseId/variants',
		new Map([[404, [UserErrorMessage.BlueprintNotFound]]]),
		showStylesAPIFactory,
		async (serverAPI, connection, event, params, _body) => {
			const showStyleBaseId = protectString<ShowStyleBaseId>(params.showStyleBaseId)
			logger.info(`API GET: ShowStyleVariants ${showStyleBaseId}`)

			check(showStyleBaseId, z.string())
			return await serverAPI.getShowStyleVariants(connection, event, showStyleBaseId)
		}
	)

	registerRoute<{ showStyleBaseId: string }, APIShowStyleVariant, string>(
		'post',
		'/showstyles/:showStyleBaseId/variants',
		new Map([[404, [UserErrorMessage.BlueprintNotFound]]]),
		showStylesAPIFactory,
		async (serverAPI, connection, event, params, body) => {
			const showStyleBaseId = protectString<ShowStyleBaseId>(params.showStyleBaseId)
			logger.info(`API POST: Add ShowStyleVariant ${showStyleBaseId}`)

			check(showStyleBaseId, z.string())
			return await serverAPI.addShowStyleVariant(connection, event, showStyleBaseId, body)
		}
	)

	registerRoute<{ showStyleBaseId: string; showStyleVariantId: string }, never, APIShowStyleVariant>(
		'get',
		'/showstyles/:showStyleBaseId/variants/:showStyleVariantId',
		new Map([[404, [UserErrorMessage.BlueprintNotFound]]]),
		showStylesAPIFactory,
		async (serverAPI, connection, event, params, _body) => {
			const showStyleBaseId = protectString<ShowStyleBaseId>(params.showStyleBaseId)
			const showStyleVariantId = protectString<ShowStyleVariantId>(params.showStyleVariantId)
			logger.info(`API GET: ShowStyleVariant ${showStyleBaseId} ${showStyleVariantId}`)

			check(showStyleBaseId, z.string())
			check(showStyleVariantId, z.string())
			return await serverAPI.getShowStyleVariant(connection, event, showStyleBaseId, showStyleVariantId)
		}
	)

	registerRoute<{ showStyleBaseId: string; showStyleVariantId: string }, APIShowStyleVariant, void>(
		'put',
		'/showstyles/:showStyleBaseId/variants/:showStyleVariantId',
		new Map([
			[400, [UserErrorMessage.BlueprintNotFound]],
			[404, [UserErrorMessage.BlueprintNotFound]],
			[412, [UserErrorMessage.RundownAlreadyActive]],
		]),
		showStylesAPIFactory,
		async (serverAPI, connection, event, params, body) => {
			const showStyleBaseId = protectString<ShowStyleBaseId>(params.showStyleBaseId)
			const showStyleVariantId = protectString<ShowStyleVariantId>(params.showStyleVariantId)
			logger.info(`API PUT: Add or Update ShowStyleVariant ${showStyleBaseId} ${showStyleVariantId}`)

			check(showStyleBaseId, z.string())
			check(showStyleVariantId, z.string())
			return await serverAPI.addOrUpdateShowStyleVariant(
				connection,
				event,
				showStyleBaseId,
				showStyleVariantId,
				body
			)
		}
	)

	registerRoute<{ showStyleBaseId: string; showStyleVariantId: string }, never, void>(
		'delete',
		'/showstyles/:showStyleBaseId/variants/:showStyleVariantId',
		new Map([
			[404, [UserErrorMessage.BlueprintNotFound]],
			[412, [UserErrorMessage.RundownAlreadyActive]],
		]),
		showStylesAPIFactory,
		async (serverAPI, connection, event, params, _body) => {
			const showStyleBaseId = protectString<ShowStyleBaseId>(params.showStyleBaseId)
			const showStyleVariantId = protectString<ShowStyleVariantId>(params.showStyleVariantId)
			logger.info(`API DELETE: ShowStyleVariant ${showStyleBaseId} ${showStyleVariantId}`)

			check(showStyleBaseId, z.string())
			check(showStyleVariantId, z.string())
			return await serverAPI.deleteShowStyleVariant(connection, event, showStyleBaseId, showStyleVariantId)
		}
	)

	registerRoute<{ showStyleId: string }, { action: ShowStyleBaseAction }, void>(
		'put',
		'/showstyles/{showStyleBaseId}/actions',
		new Map([[404, [UserErrorMessage.ShowStyleBaseNotFound]]]),
		showStylesAPIFactory,
		async (serverAPI, connection, event, params, body) => {
			const showStyleBaseId = protectString<ShowStyleBaseId>(params.showStyleId)
			const action = body.action
			logger.info(`API PUT: ShowStyleBase action ${showStyleBaseId} ${body.action.type}`)

			check(showStyleBaseId, z.string())
			check(action, zPlainObject)
			return await serverAPI.showStyleBaseAction(connection, event, showStyleBaseId, action)
		}
	)
}
