import { ExpectedPackageDBType } from '@sofie-automation/corelib/dist/dataModel/ExpectedPackages'
import type { DBRundown } from '@sofie-automation/corelib/dist/dataModel/Rundown'
import { UserError, UserErrorMessage } from '@sofie-automation/corelib/dist/error'
import { getRandomId } from '@sofie-automation/corelib/dist/lib'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import type { ExecuteActionProps, ExecuteActionResult } from '@sofie-automation/corelib/dist/worker/studio'
import type { WrappedShowStyleBlueprint } from '../blueprints/cache.js'
import { DatastoreActionExecutionContext, ActionExecutionContext } from '../blueprints/context/index.js'
import { WatchedPackagesHelper } from '../blueprints/context/watchedPackages.js'
import type { JobContext, ProcessedShowStyleCompound } from '../jobs/index.js'
import { getCurrentTime } from '../lib/index.js'
import type { ReadonlyDeep } from 'type-fest'
import type { PlayoutModel, PlayoutModelPreInit } from './model/PlayoutModel.js'
import { runJobWithPlaylistLock } from './lock.js'
import { updateTimeline } from './timeline/generate.js'
import { performTakeToNextedPart } from './take.js'
import type { ActionUserData, BlueprintExecuteActionResult } from '@sofie-automation/blueprints-integration'
import type {
	DBRundownPlaylist,
	SelectedPartInstance,
} from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { logger } from '../logging.js'
import type {
	AdLibActionId,
	BlueprintId,
	BucketAdLibActionId,
	RundownBaselineAdLibActionId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { PlayoutRundownModel } from './model/PlayoutRundownModel.js'
import { createPlayoutModelfromInitModel, loadPlayoutModelPreInit } from './model/implementation/LoadPlayoutModel.js'
import {
	ActionPartChange,
	PartAndPieceInstanceActionService,
	applyActionSideEffects,
} from '../blueprints/context/services/PartAndPieceInstanceActionService.js'
import { convertNoteToNotification } from '../notifications/util.js'
import { setPartInstanceNote } from '../notifications/partInstanceNotes.js'
import type { INoteBase } from '@sofie-automation/corelib/dist/dataModel/Notes'
import { NotificationsModelHelper } from '../notifications/NotificationsModelHelper.js'
import type { INotificationsModel } from '../notifications/NotificationsModel.js'
import { PersistentPlayoutStateStore } from '../blueprints/context/services/PersistantStateStore.js'
import { interpollateTranslation } from '@sofie-automation/corelib/dist/TranslatableMessage'
import { isValidForBranding } from '@sofie-automation/corelib/dist/playout/branding'
import type { AdLibAction } from '@sofie-automation/corelib/dist/dataModel/AdlibAction'
import type { RundownBaselineAdLibAction } from '@sofie-automation/corelib/dist/dataModel/RundownBaselineAdLibAction'
import type { BucketAdLibAction } from '@sofie-automation/corelib/dist/dataModel/BucketAdLibAction'

/**
 * Execute an AdLib Action
 */
export async function handleExecuteAdlibAction(
	context: JobContext,
	data: ExecuteActionProps
): Promise<ExecuteActionResult> {
	return runJobWithPlaylistLock(context, data, async (playlist, lock) => {
		// First load the minimum amount of data required to run the executeDataStoreAction handler
		if (!playlist) throw new Error(`Job playlist "${data.playlistId}" not found `)

		if (!playlist.activationId) throw UserError.create(UserErrorMessage.InactiveRundown, undefined, 412)
		if (!playlist.currentPartInfo) throw UserError.create(UserErrorMessage.NoCurrentPart, undefined, 412)

		const initPlayoutModel = await loadPlayoutModelPreInit(context, lock, playlist, false)

		return executeAdlibActionAndSaveModel(context, playlist, initPlayoutModel, data)
	})
}

export async function executeAdlibActionAndSaveModel(
	context: JobContext,
	playlist: DBRundownPlaylist,
	initPlayoutModel: PlayoutModelPreInit,
	data: ExecuteActionProps
): Promise<ExecuteActionResult> {
	if (!playlist.activationId) throw UserError.create(UserErrorMessage.InactiveRundown, undefined, 412)
	if (!playlist.currentPartInfo) throw UserError.create(UserErrorMessage.NoCurrentPart, undefined, 412)

	const rundown = initPlayoutModel.getRundown(playlist.currentPartInfo.rundownId)
	if (!rundown) throw new Error(`Current Rundown "${playlist.currentPartInfo.rundownId}" could not be found`)

	const showStyle = await context.getShowStyleCompound(rundown.showStyleVariantId, rundown.showStyleBaseId)

	const blueprint = await context.getShowStyleBlueprint(showStyle._id)

	if (!blueprint.blueprint.executeAction && !blueprint.blueprint.executeDataStoreAction) {
		throw UserError.create(UserErrorMessage.ActionsNotSupported)
	}

	const adLibActionDoc = await findActionDoc(context, data)

	if (adLibActionDoc && adLibActionDoc.invalid)
		throw UserError.from(
			new Error(`Cannot take invalid AdLib Action "${adLibActionDoc._id}"!`),
			UserErrorMessage.AdlibUnplayable
		)

	// Note: a bucket action is never limited to a Branding, and an action executed without an actionDocId
	// has nothing to check the Branding against
	if (adLibActionDoc && 'onlyValidForBranding' in adLibActionDoc) {
		// This must be checked before executeDataStoreAction, as that runs without the full PlayoutModel
		const currentPartInstance = await context.directCollections.PartInstances.findOne(
			playlist.currentPartInfo.partInstanceId,
			{ projection: { brandingId: 1 } }
		)
		if (!isValidForBranding(adLibActionDoc, currentPartInstance?.brandingId ?? null))
			throw UserError.from(
				new Error(`AdLib Action "${adLibActionDoc._id}" is not used with the selected Branding!`),
				UserErrorMessage.AdlibNotValidForBranding,
				undefined,
				412
			)
	}

	let watchedPackages = WatchedPackagesHelper.empty(context)
	if (adLibActionDoc && 'rundownId' in adLibActionDoc) {
		watchedPackages = await WatchedPackagesHelper.create(context, adLibActionDoc.rundownId, null, {
			fromPieceType: {
				$in: [ExpectedPackageDBType.ADLIB_ACTION, ExpectedPackageDBType.BASELINE_ADLIB_ACTION],
			},
			pieceId: data.actionDocId,
		})
	} else if (adLibActionDoc && 'bucketId' in adLibActionDoc) {
		watchedPackages = await WatchedPackagesHelper.create(context, null, adLibActionDoc.bucketId, {
			fromPieceType: ExpectedPackageDBType.BUCKET_ADLIB_ACTION,
			pieceId: data.actionDocId,
		})
	}

	const actionParameters: ExecuteActionParameters = {
		actionId: data.actionId,
		userData: data.userData,
		triggerMode: data.triggerMode,
		privateData: adLibActionDoc?.privateData,
		publicData: adLibActionDoc?.publicData,
		actionOptions: data.actionOptions,
	}

	let saveDataStoreActionNotes: Promise<void> | undefined
	try {
		const dataStoreActionNotes = await executeDataStoreAction(
			context,
			playlist,
			rundown,
			showStyle,
			blueprint,
			watchedPackages,
			actionParameters
		)

		// Save the notes immediately, as they are not dependent on the action and want to be saved even if the action fails
		if (dataStoreActionNotes.length > 0) {
			const notificationHelper = new NotificationsModelHelper(context, `playout:${playlist._id}`, playlist._id)
			storeNotificationsForCategory(
				notificationHelper,
				`dataStoreAction:${getRandomId()}`, // Always append and leave existing notes
				blueprint.blueprintId,
				dataStoreActionNotes,
				playlist.currentPartInfo ?? playlist.nextPartInfo
			)

			// Save the notifications asynchonously
			saveDataStoreActionNotes = notificationHelper.saveAllToDatabase().catch((err) => {
				logger.error(`Saving notifications from executeDatastoreAction failed: ${stringifyError(err)}`)
			})
		}
	} catch (err) {
		logger.error(`Error in showStyleBlueprint.executeDatastoreAction: ${stringifyError(err)}`)
	}

	try {
		if (blueprint.blueprint.executeAction) {
			// load a full model for the regular actions & executet the handler
			const playoutModel = await createPlayoutModelfromInitModel(context, initPlayoutModel)

			const fullRundown = playoutModel.getRundown(rundown._id)
			if (!fullRundown) throw new Error(`Rundown "${rundown._id}" missing between models`)

			try {
				const res: ExecuteActionResult = await executeActionInner(
					context,
					playoutModel,
					fullRundown,
					showStyle,
					blueprint,
					watchedPackages,
					actionParameters
				)

				// The action may have changed the same notes, so these must be saved first
				await saveDataStoreActionNotes

				await playoutModel.saveAllToDatabase()

				return res
			} catch (err) {
				playoutModel.dispose()
				throw err
			}
		}

		// if we haven't returned yet, these defaults should be correct
		return {
			queuedPartInstanceId: undefined,
			taken: false,
		}
	} finally {
		// Even if the action failed, this must not still be saving once the playlist lock is released
		await saveDataStoreActionNotes
	}
}

export interface ExecuteActionParameters {
	/** Id of the action */
	actionId: string
	/** Public-facing (and possibly even user-editable) properties defining the action behaviour */
	userData: ActionUserData
	/** Arbitraty data storage for internal use in the blueprints */
	privateData: unknown | undefined
	/** Optional arbitraty data used to modify the action parameters */
	publicData: unknown | undefined
	/** Optional arbitraty data used to modify the action parameters */
	actionOptions: { [key: string]: any } | undefined

	triggerMode: string | undefined
}

async function findActionDoc(context: JobContext, data: ExecuteActionProps) {
	if (data.actionDocId === null) return undefined

	const [adLibAction, baselineAdLibAction, bucketAdLibAction] = await Promise.all([
		context.directCollections.AdLibActions.findOne(data.actionDocId as AdLibActionId, {
			projection: {
				_id: 1,
				rundownId: 1,
				privateData: 1,
				publicData: 1,
				invalid: 1,
				onlyValidForBranding: 1,
			},
		}) as Promise<
			| Pick<AdLibAction, '_id' | 'rundownId' | 'privateData' | 'publicData' | 'invalid' | 'onlyValidForBranding'>
			| undefined
		>,
		context.directCollections.RundownBaselineAdLibActions.findOne(
			data.actionDocId as RundownBaselineAdLibActionId,
			{
				projection: {
					_id: 1,
					rundownId: 1,
					privateData: 1,
					publicData: 1,
					onlyValidForBranding: 1,
					invalid: 1,
				},
			}
		) as Promise<
			| Pick<
					RundownBaselineAdLibAction,
					'_id' | 'rundownId' | 'privateData' | 'publicData' | 'invalid' | 'onlyValidForBranding'
			  >
			| undefined
		>,
		context.directCollections.BucketAdLibActions.findOne(data.actionDocId as BucketAdLibActionId, {
			projection: {
				_id: 1,
				bucketId: 1,
				privateData: 1,
				publicData: 1,
				invalid: 1,
			},
		}) as Promise<
			Pick<BucketAdLibAction, '_id' | 'bucketId' | 'privateData' | 'publicData' | 'invalid'> | undefined
		>,
	])
	return adLibAction ?? baselineAdLibAction ?? bucketAdLibAction
}

export async function executeActionInner(
	context: JobContext,
	playoutModel: PlayoutModel,
	rundown: PlayoutRundownModel,
	showStyle: ReadonlyDeep<ProcessedShowStyleCompound>,
	blueprint: ReadonlyDeep<WrappedShowStyleBlueprint>,
	watchedPackages: WatchedPackagesHelper,
	actionParameters: ExecuteActionParameters
): Promise<ExecuteActionResult> {
	const now = getCurrentTime()

	const playlist = playoutModel.playlist

	const actionContext = new ActionExecutionContext(
		{
			name: `${rundown.rundown.name}(${playlist.name})`,
			identifier: `playlist=${playlist._id},rundown=${rundown.rundown._id},currentPartInstance=${
				playlist.currentPartInfo?.partInstanceId
			},execution=${getRandomId()}`,
		},
		context,
		playoutModel,
		showStyle,
		context.getShowStyleBlueprintConfig(showStyle),
		watchedPackages,
		new PartAndPieceInstanceActionService(context, playoutModel, showStyle)
	)

	// If any action cannot be done due to timings, that needs to be rejected by the context
	if (!blueprint.blueprint.executeAction) throw UserError.create(UserErrorMessage.ActionsNotSupported)

	logger.info(`Executing AdlibAction "${actionParameters.actionId}"`)
	logger.silly(
		`Executing AdlibAction Payload "${actionParameters.actionId}" Payload: ${JSON.stringify(
			actionParameters.userData
		)} (${actionParameters.triggerMode})`
	)

	let result: BlueprintExecuteActionResult | void

	try {
		const blueprintPersistentState = new PersistentPlayoutStateStore(
			playoutModel.playlist.privatePlayoutPersistentState,
			playoutModel.playlist.publicPlayoutPersistentState
		)

		result = await blueprint.blueprint.executeAction(
			actionContext,
			blueprintPersistentState,
			actionParameters.actionId,
			actionParameters.userData,
			actionParameters.triggerMode,
			actionParameters.privateData,
			actionParameters.publicData,
			actionParameters.actionOptions ?? {}
		)

		blueprintPersistentState.saveToModel(playoutModel)
	} catch (err) {
		logger.error(`Error in showStyleBlueprint.executeAction: ${stringifyError(err)}`)
		throw UserError.fromUnknown(err)
	}

	// If the blueprint returned an error, abort the action and throw the error
	if (result && typeof result === 'object' && result.message) {
		const messageStr = interpollateTranslation(result.message.key, result.message.args)
		const statusCode = Number.isFinite(result.errorCode)
			? Math.max(Math.min(Math.round(result.errorCode as number), 499), 400)
			: 409
		throw UserError.from(
			new Error(messageStr),
			UserErrorMessage.ValidationFailed,
			{ message: messageStr, rawMessage: result.message, details: result.details },
			statusCode
		)
	} else if (result !== undefined) {
		// Unexpected return value — does not match the BlueprintExecuteActionResult shape; treat as success but warn so it can be investigated
		logger.warn(`executeAction returned an unexpected value: ${JSON.stringify(result)}`)
	}

	// Store any notes generated by the action
	storeNotificationsForCategory(
		playoutModel,
		`adlibAction:${getRandomId()}`, // Always append and leave existing notes
		blueprint.blueprintId,
		actionContext.notes,
		playlist.currentPartInfo ?? playlist.nextPartInfo
	)

	await applyAnyExecutionSideEffects(context, playoutModel, actionContext, now)

	return {
		queuedPartInstanceId: actionContext.queuedPartInstanceId,
		taken: actionContext.takeAfterExecute,
	}
}

export async function applyAnyExecutionSideEffects(
	context: JobContext,
	playoutModel: PlayoutModel,
	actionContext: ActionExecutionContext,
	now: number
): Promise<void> {
	await applyActionSideEffects(context, playoutModel, actionContext)

	if (actionContext.takeAfterExecute) {
		await performTakeToNextedPart(context, playoutModel, now, actionContext.partToQueueAfterTake)
	} else if (
		actionContext.forceRegenerateTimeline ||
		actionContext.currentPartState !== ActionPartChange.NONE ||
		actionContext.nextPartState !== ActionPartChange.NONE
	) {
		await updateTimeline(context, playoutModel)
	}
}

async function executeDataStoreAction(
	context: JobContext,
	playlist: DBRundownPlaylist,
	rundown: DBRundown,
	showStyle: ReadonlyDeep<ProcessedShowStyleCompound>,
	blueprint: ReadonlyDeep<WrappedShowStyleBlueprint>,
	watchedPackages: WatchedPackagesHelper,
	actionParameters: ExecuteActionParameters
): Promise<INoteBase[]> {
	const executeDataStoreAction = blueprint.blueprint.executeDataStoreAction
	if (!executeDataStoreAction) return []

	// now we can execute any datastore actions
	const actionContext = new DatastoreActionExecutionContext(
		{
			name: `${rundown.name}(${playlist.name})`,
			identifier: `playlist=${playlist._id},rundown=${rundown._id},currentPartInstance=${
				playlist.currentPartInfo?.partInstanceId
			},execution=${getRandomId()}`,
		},
		context,
		showStyle,
		watchedPackages
	)
	logger.info(`Executing Datastore AdlibAction "${actionParameters.actionId}"`)
	logger.silly(
		`Datastore AdlibAction "${actionParameters.actionId}" Payload: ${JSON.stringify(actionParameters.userData)}`
	)

	try {
		await executeDataStoreAction(
			actionContext,
			actionParameters.actionId,
			actionParameters.userData,
			actionParameters.triggerMode
		)

		return actionContext.notes
	} catch (err) {
		logger.error(`Error in showStyleBlueprint.executeDatastoreAction: ${stringifyError(err)}`)
		throw err
	}
}

export function storeNotificationsForCategory(
	notificationHelper: INotificationsModel,
	notificationCategory: string,
	blueprintId: BlueprintId,
	notes: INoteBase[],
	partInstanceInfo: SelectedPartInstance | null
): void {
	for (const note of notes) {
		if (note.localId && partInstanceInfo) {
			// Store it with the other notes of the PartInstance, so that it can be replaced or removed by its localId
			setPartInstanceNote(
				notificationHelper,
				blueprintId,
				{ _id: partInstanceInfo.partInstanceId, rundownId: partInstanceInfo.rundownId },
				note
			)
			continue
		}

		notificationHelper.setNotification(notificationCategory, {
			...convertNoteToNotification(note, [blueprintId]),
			relatedTo: partInstanceInfo
				? {
						type: 'partInstance',
						rundownId: partInstanceInfo.rundownId,
						partInstanceId: partInstanceInfo.partInstanceId,
					}
				: {
						type: 'playlist',
					},
		})
	}
}
