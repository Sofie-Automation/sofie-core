import { z } from 'zod'
import { PeripheralDeviceId, StudioId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { ITranslatableMessage } from '@sofie-automation/corelib/dist/TranslatableMessage'
import { TFunction } from 'i18next'
import { check } from '../../lib/check'
import _ from 'underscore'
import { MethodContext } from '../methodContext'
import {
	DeviceTriggerArguments,
	DeviceTriggerMountedAction,
	PreviewWrappedAdLib,
} from '@sofie-automation/meteor-lib/dist/api/MountedTriggers'
import { logger } from '../../logging'
import { checkAccessAndGetPeripheralDevice } from '../../security/check'
import { StudioActionManagers } from './StudioActionManagers'
import { JobQueueWithClasses } from '@sofie-automation/shared-lib/dist/lib/JobQueueWithClasses'
import { StudioDeviceTriggerManager } from './StudioDeviceTriggerManager'
import { StudioObserver } from './StudioObserver'
import { Studios } from '../../collections'
import { InMemoryMongoCollection } from '@sofie-automation/corelib/dist/memoryCollection/index'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import { TriggersContextFactory } from './triggersContext'
import { TagsService } from './TagsService'
import { SofieError } from '@sofie-automation/corelib/dist/error'
import { AbortScope, createChildAbort, runOnAbort } from '../../lib/observerLifetime'

/**
 * Start observing studios and maintaining a device-trigger manager per studio. `createTriggersContext` is
 * injected (rather than importing a global) so the compiled actions dispatch through the process's
 * `MethodRegistry`. It is a factory because each studio needs a context bound to its own `ContentCache`.
 */
export async function startDeviceTriggersObserver(
	createTriggersContext: TriggersContextFactory,
	signal: AbortSignal
): Promise<void> {
	/** The lifetime of the observer and manager of each studio */
	const studioScopes = new Map<StudioId, AbortScope>()
	const jobQueue = new JobQueueWithClasses({
		autoStart: true,
	})

	function workInQueue(fnc: () => Promise<any>) {
		jobQueue
			.add(async () => {
				const res = await fnc()
				return res
			})
			.catch((e) => {
				logger.error(`Error in DeviceTriggers Studio observer reaction: ${stringifyError(e)}`)
			})
	}

	function createObserverAndManager(studioId: StudioId) {
		logger.debug(`Creating observer for studio "${studioId}"`)
		const scope = createChildAbort(signal)
		const manager = new StudioDeviceTriggerManager(studioId, new TagsService(), createTriggersContext)
		new StudioObserver(studioId, scope.signal, {
			onRundownContentChanged: (showStyleBaseId, cache) => {
				logger.silly(`Studio observer updating triggers for "${studioId}":"${showStyleBaseId}"`)
				workInQueue(async () => manager.updateTriggers(cache, showStyleBaseId))
			},
			onRundownContentGone: () => {
				workInQueue(async () => manager.clearTriggers())
			},
			onPieceInstancesChanged: (showStyleBaseId, cache) => {
				workInQueue(async () => manager.updatePieceInstances(cache, showStyleBaseId))
			},
		})

		// The manager goes with the observer, whether the studio is removed or the whole process ends. This is
		// queued, so that it runs after any update the observer queued before it was aborted.
		runOnAbort(scope.signal, () => workInQueue(async () => manager.stop()))

		studioScopes.set(studioId, scope)
	}

	function destroyObserverAndManager(studioId: StudioId) {
		const scope = studioScopes.get(studioId)
		if (!scope) {
			logger.error(`Observer for studio "${studioId}" not found`)
			return
		}

		studioScopes.delete(studioId)
		scope.abort()
	}

	await Studios.observeChanges(
		{},
		{
			added: (studioId) => {
				createObserverAndManager(studioId)
			},
			removed: (studioId) => {
				destroyObserverAndManager(studioId)
			},
		},
		{ projection: { _id: 1 }, signal }
	)
}

export const DeviceTriggerMountedActions = new InMemoryMongoCollection<DeviceTriggerMountedAction>(
	'deviceTriggerMountedActions'
)
export const DeviceTriggerMountedActionAdlibsPreview = new InMemoryMongoCollection<PreviewWrappedAdLib>(
	'deviceTriggerMountedActionAdlibsPreview'
)

export async function receiveInputDeviceTrigger(
	context: MethodContext,
	peripheralDeviceId: PeripheralDeviceId,
	deviceToken: string,
	deviceId: string,
	triggerId: string,
	values?: DeviceTriggerArguments
): Promise<void> {
	const peripheralDevice = await checkAccessAndGetPeripheralDevice(peripheralDeviceId, deviceToken, context)
	check(deviceId, z.string())
	check(triggerId, z.string())

	const studioId = peripheralDevice.studioAndConfigId?.studioId
	if (!studioId) throw new SofieError(400, `Peripheral Device "${peripheralDevice._id}" not assigned to a studio`)

	logger.debug(
		`Received trigger from "${peripheralDevice._id}": "${deviceId}" "${triggerId}" ${
			values !== undefined ? JSON.stringify(values) : '(empty)'
		}`
	)

	const actionManager = StudioActionManagers.get(studioId)

	if (!actionManager)
		throw new SofieError(500, `No Studio Action Manager available to handle trigger in Studio "${studioId}"`)

	const mountedActions = DeviceTriggerMountedActions.findFetch({
		deviceId,
		deviceTriggerId: triggerId,
	})

	for (const mountedAction of mountedActions) {
		if (values && !_.isMatch(values, mountedAction.values)) return
		const executableAction = actionManager.getAction(mountedAction.actionId)
		if (!executableAction)
			throw new SofieError(
				500,
				`Executable action not found when processing trigger "${deviceId}" "${triggerId}"`
			)

		const context = actionManager.getContext()
		if (!context) throw new SofieError(500, `Undefined Device Trigger context for studio "${studioId}"`)

		await executableAction.execute(
			((t: ITranslatableMessage) => t.key ?? t) as unknown as TFunction, // TFunction has some odd generic constraints on the return type now
			`${deviceId}: ${triggerId}`,
			context
		)
	}
}
