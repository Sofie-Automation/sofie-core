import { SofieError, UserError, UserErrorMessage } from '@sofie-automation/corelib/dist/error'
import { z } from 'zod'
import { logger } from '../../../logging.js'
import type { APIFactory, APIRegisterHook, ServerAPIContext } from './types.js'
import { protectString, unprotectString } from '@sofie-automation/corelib/dist/protectedString'
import type { PeripheralDeviceId, StudioId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { check, zPlainObject } from '../../../lib/check.js'
import {
	type APIBlueprintFixUpConfigMessage,
	type APIBlueprintValidateAndApplyConfigResult,
	type APIStudio,
	type APIStudioBaselineReloadResult,
	type StudioAction,
	StudioActionType,
	type StudiosRestAPI,
} from '../../../lib/rest/v1/index.js'
import { ClientAPI } from '@sofie-automation/meteor-lib/dist/api/client'
import {
	Blueprints,
	PeripheralDevices,
	RundownPlaylists,
	Studios,
	waitForStudioRundownVersionHash,
} from '../../../collections/index.js'
import {
	APIBlueprintFixUpConfigMessageFrom,
	APIStudioFrom,
	studioFrom,
	validateAPIBlueprintConfigForStudio,
} from './typeConversion.js'
import {
	fixupConfigForStudio,
	runUpgradeForStudio,
	updateStudioBaseline,
	validateConfigForStudio,
} from '../../../migration/upgrades/index.js'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { ServerClientAPI } from '../../client.js'
import { assertNever, literal } from '@sofie-automation/corelib/dist/lib'
import { getCurrentTime } from '../../../lib/lib.js'
import { StudioJobs } from '@sofie-automation/corelib/dist/worker/studio'
import type { DBStudio, StudioDeviceSettings } from '@sofie-automation/corelib/dist/dataModel/Studio'
import type { PeripheralDevice } from '@sofie-automation/corelib/dist/dataModel/PeripheralDevice'
import { ServerPlayoutAPI } from '../../playout/playout.js'
import {
	assertBlueprintConfigCanBeValidatedAndApplied,
	assertBlueprintConfigValidationPassed,
	assertBlueprintFixUpNeeded,
	checkValidation,
} from './index.js'
import {
	type StudioFields,
	studioFieldSpecifier,
} from '../../../publications/blueprintUpgradeStatus/reactiveContentCache.js'
import type { Blueprint } from '@sofie-automation/corelib/dist/dataModel/Blueprint'
import { BlueprintManifestType } from '@sofie-automation/blueprints-integration'
import { assertConnectionHasOneOfPermissions } from '../../../security/auth.js'
import type { UserPermissions } from '@sofie-automation/meteor-lib/dist/userPermissions'
import {
	applyAndValidateOverrides,
	type ObjectOverrideSetOp,
} from '@sofie-automation/corelib/dist/settings/objectWithOverrides'
import type { DDPClientConnection } from '../../../ddp-server/types.js'
import { createKeyedLock } from './keyedLock.js'

const PERMISSIONS_FOR_PLAYOUT_USERACTION: Array<keyof UserPermissions> = ['studio']

/**
 * Ensures that config writes, validation and upgrades for the same Studio don't interleave.
 * Otherwise an apply could run an upgrade with a config that is about to be rejected and rolled back.
 */
const runWithStudioConfigLock = createKeyedLock<StudioId>()

/**
 * Validate the stored config of a Studio.
 * If validation fails, the previous document is restored (or a newly created one is removed),
 * so that a rejected config is not left stored for a later upgrade to apply.
 */
async function validateOrRollbackStudio(
	method: string,
	studioId: StudioId,
	previousStudio: DBStudio | undefined
): Promise<void> {
	try {
		const validation = await validateConfigForStudio(studioId)
		checkValidation(method, validation.messages)
	} catch (e) {
		if (previousStudio) {
			await Studios.replaceAsync(previousStudio)
		} else {
			await Studios.removeAsync(studioId)
		}
		throw e
	}
}

class StudiosServerAPI implements StudiosRestAPI {
	constructor(private context: ServerAPIContext) {}

	async getStudios(
		_connection: DDPClientConnection,
		_event: string
	): Promise<ClientAPI.ClientResponse<Array<{ id: string }>>> {
		const studios = (await Studios.findFetchAsync({}, { projection: { _id: 1 } })) as Array<Pick<DBStudio, '_id'>>

		return ClientAPI.responseSuccess(studios.map((studio) => ({ id: unprotectString(studio._id) })))
	}

	async addStudio(
		_connection: DDPClientConnection,
		_event: string,
		apiStudio: APIStudio
	): Promise<ClientAPI.ClientResponse<string>> {
		const studioCount = await Studios.countDocuments()
		if (studioCount > 0) {
			return ClientAPI.responseError(UserError.create(UserErrorMessage.SystemSingleStudio, {}, 400))
		}

		const blueprintConfigValidation = await validateAPIBlueprintConfigForStudio(apiStudio)
		checkValidation(`addStudio`, blueprintConfigValidation)

		const newStudio = await studioFrom(apiStudio)
		if (!newStudio) throw new SofieError(400, `Invalid Studio`)

		const newStudioId = await Studios.insertAsync(newStudio)

		const validation = await validateConfigForStudio(newStudioId)
		checkValidation(`addStudio ${newStudioId}`, validation.messages)

		await runUpgradeForStudio(newStudioId)
		await updateStudioBaseline(newStudioId)
		return ClientAPI.responseSuccess(unprotectString(newStudioId), 200)
	}

	async getStudio(
		_connection: DDPClientConnection,
		_event: string,
		studioId: StudioId
	): Promise<ClientAPI.ClientResponse<APIStudio>> {
		const studio = await Studios.findOneAsync(studioId)
		if (!studio) throw new SofieError(404, `Studio ${studioId} not found`)

		return ClientAPI.responseSuccess(await APIStudioFrom(studio))
	}

	async addOrUpdateStudio(
		_connection: DDPClientConnection,
		_event: string,
		studioId: StudioId,
		apiStudio: APIStudio
	): Promise<ClientAPI.ClientResponse<string | false>> {
		const blueprintConfigValidation = await validateAPIBlueprintConfigForStudio(apiStudio)
		checkValidation(`addOrUpdateStudio ${studioId}`, blueprintConfigValidation)

		return runWithStudioConfigLock(studioId, async () => {
			const existingStudio = await Studios.findOneAsync(studioId)
			if (existingStudio) {
				const playlists = (await RundownPlaylists.findFetchAsync(
					{ studioId },
					{
						projection: {
							activationId: 1,
						},
					}
				)) as Array<Pick<DBRundownPlaylist, 'activationId'>>
				if (playlists.some((p) => p.activationId !== undefined)) {
					throw new SofieError(
						412,
						`Studio ${studioId} cannot be updated, it is in use in an active Playlist`
					)
				}
			}

			const newStudio = await studioFrom(apiStudio, studioId)
			if (!newStudio) throw new SofieError(400, `Invalid Studio`)

			await Studios.replaceAsync(newStudio)

			await validateOrRollbackStudio(`addOrUpdateStudio ${studioId}`, studioId, existingStudio)

			// wait for the upsert to complete before upgrade
			await new Promise<void>((resolve) => setTimeout(() => resolve(), 200))

			await runUpgradeForStudio(studioId)

			// The studio hash updates with a delay, wait for it before regenerating the baseline
			await waitForStudioRundownVersionHash(studioId)

			return ClientAPI.responseSuccess(await updateStudioBaseline(studioId))
		})
	}

	async getStudioConfig(
		_connection: DDPClientConnection,
		_event: string,
		studioId: StudioId
	): Promise<ClientAPI.ClientResponse<object>> {
		const studio = await Studios.findOneAsync(studioId)
		if (!studio) throw new SofieError(404, `Studio ${studioId} not found`)

		return ClientAPI.responseSuccess((await APIStudioFrom(studio)).config)
	}

	async updateStudioConfig(
		_connection: DDPClientConnection,
		_event: string,
		studioId: StudioId,
		config: object
	): Promise<ClientAPI.ClientResponse<string | false>> {
		return runWithStudioConfigLock(studioId, async () => {
			const existingStudio = await Studios.findOneAsync(studioId)
			if (!existingStudio) {
				throw new SofieError(404, `Studio ${studioId} not found`)
			}

			const apiStudio = await APIStudioFrom(existingStudio)
			apiStudio.config = config

			const blueprintConfigValidation = await validateAPIBlueprintConfigForStudio(apiStudio)
			checkValidation(`updateStudioConfig ${studioId}`, blueprintConfigValidation)

			const newStudio = await studioFrom(apiStudio, studioId)
			if (!newStudio) throw new SofieError(400, `Invalid Studio`)

			await Studios.replaceAsync(newStudio)

			await validateOrRollbackStudio(`updateStudioConfig ${studioId}`, studioId, existingStudio)

			// wait for the upsert to complete before upgrade
			await new Promise<void>((resolve) => setTimeout(() => resolve(), 200))

			await runUpgradeForStudio(studioId)

			// The studio hash updates with a delay, wait for it before regenerating the baseline
			await waitForStudioRundownVersionHash(studioId)

			return ClientAPI.responseSuccess(await updateStudioBaseline(studioId))
		})
	}

	async fixupStudioConfig(
		_connection: DDPClientConnection,
		_event: string,
		studioId: StudioId
	): Promise<ClientAPI.ClientResponse<APIBlueprintFixUpConfigMessage[]>> {
		const studio = (await Studios.findOneAsync(studioId, {
			projection: { blueprintId: 1, lastBlueprintFixUpHash: 1 },
		})) as Pick<DBStudio, 'blueprintId' | 'lastBlueprintFixUpHash'> | undefined
		if (!studio)
			throw UserError.from(
				new Error(`Studio ${studioId} not found`),
				UserErrorMessage.StudioNotFound,
				undefined,
				404
			)

		const blueprint = studio.blueprintId
			? ((await Blueprints.findOneAsync(
					{ _id: studio.blueprintId, blueprintType: BlueprintManifestType.STUDIO },
					{ projection: { _id: 1, blueprintHash: 1, hasFixUpFunction: 1 } }
				)) as Pick<Blueprint, '_id' | 'blueprintHash' | 'hasFixUpFunction'> | undefined)
			: undefined
		if (!blueprint)
			throw UserError.from(
				new Error(`Studio ${studioId} does not have a valid blueprint`),
				UserErrorMessage.BlueprintNotFound,
				undefined,
				412
			)

		assertBlueprintFixUpNeeded(studio.lastBlueprintFixUpHash, blueprint)

		const messages = await fixupConfigForStudio(studioId)

		return ClientAPI.responseSuccess(messages.map(APIBlueprintFixUpConfigMessageFrom))
	}

	async applyStudioConfig(
		_connection: DDPClientConnection,
		_event: string,
		studioId: StudioId
	): Promise<ClientAPI.ClientResponse<APIBlueprintValidateAndApplyConfigResult>> {
		return runWithStudioConfigLock(studioId, async () => {
			const studio = (await Studios.findOneAsync(studioId, { projection: studioFieldSpecifier })) as
				Pick<DBStudio, StudioFields> | undefined
			if (!studio)
				throw UserError.from(
					new Error(`Studio ${studioId} not found`),
					UserErrorMessage.StudioNotFound,
					undefined,
					404
				)

			const blueprint = studio.blueprintId
				? await Blueprints.findOneAsync({
						_id: studio.blueprintId,
						blueprintType: BlueprintManifestType.STUDIO,
					})
				: undefined
			const changes = assertBlueprintConfigCanBeValidatedAndApplied(studio, blueprint, {
				configPresets: blueprint?.studioConfigPresets,
				configSchema: blueprint?.studioConfigSchema,
			})

			const messages = assertBlueprintConfigValidationPassed(await validateConfigForStudio(studioId))
			await runUpgradeForStudio(studioId)

			return ClientAPI.responseSuccess({ changes, messages })
		})
	}

	async reloadStudioBaseline(
		_connection: DDPClientConnection,
		_event: string,
		studioId: StudioId
	): Promise<ClientAPI.ClientResponse<APIStudioBaselineReloadResult>> {
		// The studio hash updates with a delay, wait for it so recent changes are picked up
		await waitForStudioRundownVersionHash(studioId)

		const studio = await Studios.findOneAsync(studioId)
		if (!studio)
			throw UserError.from(
				new Error(`Studio ${studioId} not found`),
				UserErrorMessage.StudioNotFound,
				undefined,
				404
			)

		// The baseline job silently skips the reload while a playlist is active, so refuse it here instead
		const activePlaylist = await RundownPlaylists.findOneAsync(
			{ studioId, activationId: { $exists: true } },
			{ projection: { _id: 1 } }
		)
		if (activePlaylist) throw UserError.create(UserErrorMessage.StudioBaselineReloadWhileActive, undefined, 412)

		const outdatedReason = await ServerPlayoutAPI.shouldUpdateStudioBaseline(studio)
		await updateStudioBaseline(studioId)

		// The result of the baseline job is checked before the regenerated timeline is saved, so it reports the state
		// from before the reload. The job completes once the timeline has been saved, so check the saved state instead
		const updatedStudio = await Studios.findOneAsync(studioId)
		const remainingReason = updatedStudio ? await ServerPlayoutAPI.shouldUpdateStudioBaseline(updatedStudio) : false

		return ClientAPI.responseSuccess({
			outdatedReason: outdatedReason || null,
			remainingReason: remainingReason || null,
		})
	}

	async deleteStudio(
		connection: DDPClientConnection,
		event: string,
		studioId: StudioId
	): Promise<ClientAPI.ClientResponse<void>> {
		const studioCount = await Studios.countDocuments()
		if (studioCount === 1) {
			throw new SofieError(
				400,
				`The last studio in the system cannot be deleted (there must be at least one studio)`
			)
		}

		const existingStudio = await Studios.findOneAsync(studioId)
		if (existingStudio) {
			const playlists = (await RundownPlaylists.findFetchAsync(
				{ studioId },
				{
					projection: {
						activationId: 1,
					},
				}
			)) as Array<Pick<DBRundownPlaylist, 'activationId'>>
			if (playlists.some((p) => p.activationId !== undefined)) {
				throw new SofieError(412, `Studio ${studioId} cannot be deleted, it is in use in an active Playlist`)
			}
		}

		await PeripheralDevices.updateAsync(
			{ 'studioAndConfigId.studioId': studioId },
			{ $unset: { studioAndConfigId: 1 } },
			{ multi: true }
		)

		const rundownPlaylists = (await RundownPlaylists.findFetchAsync(
			{ studioId },
			{
				projection: {
					_id: 1,
				},
			}
		)) as Array<Pick<DBRundownPlaylist, '_id'>>

		const promises = rundownPlaylists.map(async (rundownPlaylist) =>
			ServerClientAPI.runUserActionInLogForPlaylistOnWorker(
				this.context.getMethodContext(connection),
				event,
				getCurrentTime(),
				rundownPlaylist._id,
				() => {
					check(rundownPlaylist._id, z.string())
				},
				StudioJobs.RemovePlaylist,
				{
					playlistId: rundownPlaylist._id,
				}
			)
		)

		await Promise.all(promises)
		await Studios.removeAsync(studioId)

		return ClientAPI.responseSuccess(undefined, 200)
	}

	async switchRouteSet(
		connection: DDPClientConnection,
		event: string,
		studioId: StudioId,
		routeSetId: string,
		state: boolean
	) {
		return ServerClientAPI.runUserActionInLog(
			this.context.getMethodContext(connection),
			event,
			getCurrentTime(),
			'switchRouteSet',
			{ studioId, routeSetId, state },
			async () => {
				check(studioId, z.string())
				check(routeSetId, z.string())
				check(state, z.boolean())

				assertConnectionHasOneOfPermissions(connection, ...PERMISSIONS_FOR_PLAYOUT_USERACTION)

				return ServerPlayoutAPI.switchRouteSet(studioId, routeSetId, state)
			}
		)
	}

	async getPeripheralDevicesForStudio(
		_connection: DDPClientConnection,
		_event: string,
		studioId: StudioId
	): Promise<ClientAPI.ClientResponse<Array<{ id: string }>>> {
		const peripheralDevices = (await PeripheralDevices.findFetchAsync(
			{ 'studioAndConfigId.studioId': studioId },
			{ projection: { _id: 1 } }
		)) as Array<Pick<PeripheralDevice, '_id'>>

		return ClientAPI.responseSuccess(peripheralDevices.map((p) => ({ id: unprotectString(p._id) })))
	}

	async attachDeviceToStudio(
		_connection: DDPClientConnection,
		_event: string,
		studioId: StudioId,
		deviceId: PeripheralDeviceId,
		configId: string | undefined
	): Promise<ClientAPI.ClientResponse<void>> {
		return runWithStudioConfigLock(studioId, async () => {
			const studio = await Studios.findOneAsync(studioId)
			if (!studio)
				return ClientAPI.responseError(
					UserError.from(new Error(`Studio does not exist`), UserErrorMessage.StudioNotFound, undefined, 404)
				)

			const device = await PeripheralDevices.findOneAsync(deviceId)
			if (!device)
				return ClientAPI.responseError(
					UserError.from(
						new Error(`Studio does not exist`),
						UserErrorMessage.PeripheralDeviceNotFound,
						undefined,
						404
					)
				)

			if (device.studioAndConfigId !== undefined && device.studioAndConfigId.studioId !== studio._id) {
				return ClientAPI.responseError(
					UserError.from(
						new Error(`Device already attached to studio`),
						UserErrorMessage.DeviceAlreadyAttachedToStudio,
						undefined,
						412
					)
				)
			}

			// If no configId is provided, use the id of the device
			configId = configId || unprotectString(device._id)

			// Ensure that the requested config blob exists
			const availableDeviceSettings = applyAndValidateOverrides(
				studio.peripheralDeviceSettings.deviceSettings
			).obj
			if (!availableDeviceSettings[configId]) {
				await Studios.updateAsync(studioId, {
					$push: {
						'peripheralDeviceSettings.deviceSettings.overrides': literal<ObjectOverrideSetOp>({
							op: 'set',
							path: configId,
							value: literal<StudioDeviceSettings>({
								name: device.name,
								options: {},
							}),
						}),
					},
				})
			}

			await PeripheralDevices.updateAsync(deviceId, {
				$set: {
					studioAndConfigId: {
						studioId,
						configId,
					},
				},
			})

			return ClientAPI.responseSuccess(undefined, 200)
		})
	}

	async detachDeviceFromStudio(
		_connection: DDPClientConnection,
		_event: string,
		studioId: StudioId,
		deviceId: PeripheralDeviceId
	) {
		const studio = await Studios.findOneAsync(studioId)
		if (!studio)
			return ClientAPI.responseError(
				UserError.from(new Error(`Studio does not exist`), UserErrorMessage.StudioNotFound, undefined, 404)
			)
		await PeripheralDevices.updateAsync(
			{
				_id: deviceId,
				'studioAndConfigId.studioId': studioId,
			},
			{
				$unset: {
					studioAndConfigId: 1,
				},
			}
		)

		return ClientAPI.responseSuccess(undefined, 200)
	}

	async studioAction(
		_connection: DDPClientConnection,
		_event: string,
		studioId: StudioId,
		action: StudioAction
	): Promise<ClientAPI.ClientResponse<void>> {
		switch (action.type) {
			case StudioActionType.BLUEPRINT_UPGRADE:
				return ClientAPI.responseSuccess(await runUpgradeForStudio(studioId))
			default:
				assertNever(action.type)
				throw new SofieError(400, `Invalid action type`)
		}
	}
}

class StudiosAPIFactory implements APIFactory<StudiosRestAPI> {
	createServerAPI(context: ServerAPIContext): StudiosRestAPI {
		return new StudiosServerAPI(context)
	}
}

export function registerRoutes(registerRoute: APIRegisterHook<StudiosRestAPI>): void {
	const studiosAPIFactory = new StudiosAPIFactory()

	registerRoute<never, never, Array<{ id: string }>>(
		'get',
		'/studios',
		new Map(),
		studiosAPIFactory,
		async (serverAPI, connection, event, _params, _) => {
			logger.info(`API GET: Studios`)
			return await serverAPI.getStudios(connection, event)
		}
	)

	registerRoute<{ studioId: string }, APIStudio, string>(
		'post',
		'/studios',
		new Map(),
		studiosAPIFactory,
		async (serverAPI, connection, event, _params, body) => {
			logger.info(`API POST: Add studio ${body.name}`)
			return await serverAPI.addStudio(connection, event, body)
		}
	)

	registerRoute<{ studioId: string }, never, APIStudio>(
		'get',
		'/studios/:studioId',
		new Map([[404, [UserErrorMessage.StudioNotFound]]]),
		studiosAPIFactory,
		async (serverAPI, connection, event, params, _) => {
			const studioId = protectString<StudioId>(params.studioId)
			logger.info(`API GET: studio ${studioId}`)

			check(studioId, z.string())
			return await serverAPI.getStudio(connection, event, studioId)
		}
	)

	registerRoute<{ studioId: string }, APIStudio, string | false>(
		'put',
		'/studios/:studioId',
		new Map([
			[404, [UserErrorMessage.StudioNotFound]],
			[409, [UserErrorMessage.ValidationFailed]],
		]),
		studiosAPIFactory,
		async (serverAPI, connection, event, params, body) => {
			const studioId = protectString<StudioId>(params.studioId)
			logger.info(`API PUT: Add or Update studio ${studioId} ${body.name}`)

			check(studioId, z.string())
			return await serverAPI.addOrUpdateStudio(connection, event, studioId, body)
		}
	)

	registerRoute<{ studioId: string }, never, object>(
		'get',
		'/studios/:studioId/config',
		new Map([[404, [UserErrorMessage.StudioNotFound]]]),
		studiosAPIFactory,
		async (serverAPI, connection, event, params, _) => {
			const studioId = protectString<StudioId>(params.studioId)
			logger.info(`API GET: studio config ${studioId}`)

			check(studioId, z.string())
			return await serverAPI.getStudioConfig(connection, event, studioId)
		}
	)

	registerRoute<{ studioId: string }, object, string | false>(
		'put',
		'/studios/:studioId/config',
		new Map([
			[404, [UserErrorMessage.StudioNotFound]],
			[409, [UserErrorMessage.ValidationFailed]],
		]),
		studiosAPIFactory,
		async (serverAPI, connection, event, params, body) => {
			const studioId = protectString<StudioId>(params.studioId)
			logger.info(`API PUT: Update studio config ${studioId}`)

			check(studioId, z.string())
			return await serverAPI.updateStudioConfig(connection, event, studioId, body)
		}
	)

	registerRoute<{ studioId: string }, never, APIBlueprintFixUpConfigMessage[]>(
		'post',
		'/studios/:studioId/config/fixup',
		new Map([[404, [UserErrorMessage.StudioNotFound]]]),
		studiosAPIFactory,
		async (serverAPI, connection, event, params, _) => {
			const studioId = protectString<StudioId>(params.studioId)
			logger.info(`API POST: Fix up studio config ${studioId}`)

			check(studioId, z.string())
			return await serverAPI.fixupStudioConfig(connection, event, studioId)
		}
	)

	registerRoute<{ studioId: string }, never, APIBlueprintValidateAndApplyConfigResult>(
		'post',
		'/studios/:studioId/config/apply',
		new Map([[404, [UserErrorMessage.StudioNotFound]]]),
		studiosAPIFactory,
		async (serverAPI, connection, event, params, _) => {
			const studioId = protectString<StudioId>(params.studioId)
			logger.info(`API POST: Validate and apply studio config ${studioId}`)

			check(studioId, z.string())
			return await serverAPI.applyStudioConfig(connection, event, studioId)
		}
	)

	registerRoute<{ studioId: string }, never, APIStudioBaselineReloadResult>(
		'post',
		'/studios/:studioId/baseline/reload',
		new Map([[404, [UserErrorMessage.StudioNotFound]]]),
		studiosAPIFactory,
		async (serverAPI, connection, event, params, _) => {
			const studioId = protectString<StudioId>(params.studioId)
			logger.info(`API POST: Reload studio baseline ${studioId}`)

			check(studioId, z.string())
			return await serverAPI.reloadStudioBaseline(connection, event, studioId)
		}
	)

	registerRoute<{ studioId: string }, never, void>(
		'delete',
		'/studios/:studioId',
		new Map([[404, [UserErrorMessage.StudioNotFound]]]),
		studiosAPIFactory,
		async (serverAPI, connection, event, params, _) => {
			const studioId = protectString<StudioId>(params.studioId)
			logger.info(`API DELETE: studio ${studioId}`)

			check(studioId, z.string())
			return await serverAPI.deleteStudio(connection, event, studioId)
		}
	)

	registerRoute<{ studioId: string }, never, Array<{ id: string }>>(
		'get',
		'/studios/:studioId/devices',
		new Map([[404, [UserErrorMessage.StudioNotFound]]]),
		studiosAPIFactory,
		async (serverAPI, connection, event, params, _) => {
			const studioId = protectString<StudioId>(params.studioId)
			logger.info(`API GET: peripheral devices for studio ${studioId}`)

			check(studioId, z.string())
			return await serverAPI.getPeripheralDevicesForStudio(connection, event, studioId)
		}
	)

	registerRoute<{ studioId: string }, { routeSetId: string; active: boolean }, void>(
		'put',
		'/studios/:studioId/switch-route-set',
		new Map([[404, [UserErrorMessage.StudioNotFound]]]),
		studiosAPIFactory,
		async (serverAPI, connection, event, params, body) => {
			const studioId = protectString<StudioId>(params.studioId)
			const routeSetId = body.routeSetId
			const active = body.active
			logger.info(`API PUT: switch-route-set ${studioId} ${routeSetId} ${active}`)

			check(studioId, z.string())
			check(routeSetId, z.string())
			check(active, z.boolean())
			return await serverAPI.switchRouteSet(connection, event, studioId, routeSetId, active)
		}
	)

	registerRoute<{ studioId: string }, { deviceId: string; configId: string | undefined }, void>(
		'put',
		'/studios/:studioId/devices',
		new Map([
			[404, [UserErrorMessage.StudioNotFound]],
			[412, [UserErrorMessage.DeviceAlreadyAttachedToStudio]],
		]),
		studiosAPIFactory,
		async (serverAPI, connection, events, params, body) => {
			const studioId = protectString<StudioId>(params.studioId)
			const deviceId = protectString<PeripheralDeviceId>(body.deviceId)
			const configId = body.configId
			logger.info(`API PUT: Attach device ${deviceId} to studio ${studioId} (${configId})`)

			return await serverAPI.attachDeviceToStudio(connection, events, studioId, deviceId, configId)
		}
	)

	registerRoute<{ studioId: string; deviceId: string }, never, void>(
		'delete',
		'/studios/:studioId/devices/:deviceId',
		new Map([[404, [UserErrorMessage.StudioNotFound]]]),
		studiosAPIFactory,
		async (serverAPI, connection, events, params, _) => {
			const studioId = protectString<StudioId>(params.studioId)
			const deviceId = protectString<PeripheralDeviceId>(params.deviceId)
			logger.info(`API DELETE: Detach device ${deviceId} from studio ${studioId}`)

			return await serverAPI.detachDeviceFromStudio(connection, events, studioId, deviceId)
		}
	)

	registerRoute<{ studioId: string }, { action: StudioAction }, void>(
		'post',
		'/studios/{studioId}/action',
		new Map([[404, [UserErrorMessage.StudioNotFound]]]),
		studiosAPIFactory,
		async (serverAPI, connection, event, params, body) => {
			const studioId = protectString<StudioId>(params.studioId)
			const action = body.action
			logger.info(`API POST: Studio action ${studioId} ${body.action.type}`)

			check(studioId, z.string())
			check(action, zPlainObject)
			return await serverAPI.studioAction(connection, event, studioId, action)
		}
	)
}
