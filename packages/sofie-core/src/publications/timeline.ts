import { z } from 'zod'
import { getRoutedTimeline } from '@sofie-automation/meteor-lib/dist/collections/Timeline'
import {
	RoutedTimeline,
	TimelineComplete,
	TimelineHash,
	deserializeTimelineBlob,
	serializeTimelineBlob,
	TimelineBlob,
} from '@sofie-automation/corelib/dist/dataModel/Timeline'
import { MeteorPubSub } from '@sofie-automation/meteor-lib/dist/api/pubsub'
import { FindOptions } from '@sofie-automation/meteor-lib/dist/collections/lib'
import {
	CustomPublish,
	SetupObserversResult,
	setUpOptimizedObserverArray,
	TriggerUpdate,
} from '../lib/customPublication'
import { getActiveRoutes } from '@sofie-automation/meteor-lib/dist/collections/Studios'
import { fetchStudioIds, fetchStudioLight } from '../optimizations'
import { FastTrackObservers, setupFastTrackObserver } from './fastTrack'
import { logger } from '../logging'
import { getRandomId, literal } from '@sofie-automation/corelib/dist/lib'
import type { Time } from '@sofie-automation/shared-lib/dist/lib/lib'
import type { ReadonlyDeep } from 'type-fest'
import { PeripheralDeviceId, StudioId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { DBTimelineDatastoreEntry } from '@sofie-automation/corelib/dist/dataModel/TimelineDatastore'
import { Studios, Timeline, TimelineDatastore } from '../collections'
import { check } from '../lib/check'
import { ResultingMappingRoutes, StudioLight } from '@sofie-automation/corelib/dist/dataModel/Studio'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import {
	PeripheralDevicePubSub,
	PeripheralDevicePubSubCollectionsNames,
} from '@sofie-automation/shared-lib/dist/pubsub/peripheralDevice'
import { applyAndValidateOverrides } from '@sofie-automation/corelib/dist/settings/objectWithOverrides'
import { checkAccessAndGetPeripheralDevice } from '../security/check'
import { assertConnectionHasOneOfPermissions } from '../security/auth'
import type { PublicationRegistry } from '../publicationRegistry'

export function registerTimelinePublications(registry: PublicationRegistry): void {
	registry.publish(CorelibPubSub.timelineDatastore, async (context) => {
		assertConnectionHasOneOfPermissions(context.connection, 'testing')

		return TimelineDatastore.findWithCursor({})
	})

	registry.customPublish(
		PeripheralDevicePubSub.timelineForDevice,
		PeripheralDevicePubSubCollectionsNames.studioTimeline,
		async (context, pub, deviceId: PeripheralDeviceId, token: string | undefined) => {
			check(deviceId, z.string())

			const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, token, context)

			const studioId = peripheralDevice.studioAndConfigId?.studioId
			if (!studioId) return

			await createObserverForTimelinePublication(pub, studioId)
		}
	)
	registry.publish(
		PeripheralDevicePubSub.timelineDatastoreForDevice,
		async (context, deviceId: PeripheralDeviceId, token: string | undefined) => {
			check(deviceId, z.string())

			const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, token, context)

			const studioId = peripheralDevice.studioAndConfigId?.studioId
			if (!studioId) return null

			const modifier: FindOptions<DBTimelineDatastoreEntry> = {
				fields: {},
			}

			return TimelineDatastore.findWithCursor({ studioId }, modifier)
		}
	)

	registry.customPublish(
		MeteorPubSub.timelineForStudio,
		PeripheralDevicePubSubCollectionsNames.studioTimeline,
		async (context, pub) => {
			assertConnectionHasOneOfPermissions(context.connection, 'testing')

			// Find the first studioId. There should only be one, but we don't know what it will be
			const studioIds = await fetchStudioIds({})
			if (studioIds.length < 1) throw new Error('No studios found')

			await createObserverForTimelinePublication(pub, studioIds[0])
		}
	)

	registry.publish(MeteorPubSub.abPlaybackDebugForStudio, async (context) => {
		assertConnectionHasOneOfPermissions(context.connection, 'testing')

		// Find the first studioId. There should only be one, but we don't know what it will be
		const studioIds = await fetchStudioIds({})
		if (studioIds.length < 1) throw new Error('No studios found')

		return Timeline.findWithCursor(
			{ _id: studioIds[0] },
			{
				projection: {
					timelineHash: 1,
					generated: 1,
					timelineBlob: 1,
					abPlaybackDebug: 1,
				},
			}
		)
	})
}

interface RoutedTimelineArgs {
	readonly studioId: StudioId
}

interface RoutedTimelineState {
	timeline: ReadonlyDeep<TimelineComplete> | undefined

	// invalidateStudio: boolean
	studio: StudioLight | undefined
	routes: ResultingMappingRoutes | undefined

	// re-calc of timeline using timelineHash:
	timelineHash: TimelineHash | undefined
	timelineGenerated: Time
	routedTimeline: TimelineBlob | undefined
}
interface RoutedTimelineUpdateProps {
	invalidateStudio?: boolean

	timeline?: ReadonlyDeep<TimelineComplete> | null
}

async function setupTimelinePublicationObservers(
	args: ReadonlyDeep<RoutedTimelineArgs>,
	triggerUpdate: TriggerUpdate<RoutedTimelineUpdateProps>
): Promise<SetupObserversResult> {
	// Set up observers:
	return [
		Studios.observeChanges(
			args.studioId,
			{
				added: () => triggerUpdate({ invalidateStudio: true }),
				changed: () => triggerUpdate({ invalidateStudio: true }),
				removed: () => triggerUpdate({ invalidateStudio: true }),
			},
			{
				projection: {
					// It should be enough to watch the mappingsHash, since that should change whenever there is a
					// change to the mappings or the routes
					mappingsHash: 1,
				},
			}
		),
		Timeline.observe(
			args.studioId,
			{
				added: (timeline) => triggerUpdate({ timeline }),
				changed: (timeline) => triggerUpdate({ timeline }),
				removed: () => triggerUpdate({ timeline: null }),
			},
			{
				// This is latency sensitive, so avoid loading the debug info which can be large
				projection: { abPlaybackDebug: 0 },
			}
		),
		setupFastTrackObserver(FastTrackObservers.TIMELINE, [args.studioId], (timeline: TimelineComplete) => {
			triggerUpdate({
				timeline,
			})
		}),
	]
}

async function manipulateTimelinePublicationData(
	args: RoutedTimelineArgs,
	state: Partial<RoutedTimelineState>,
	updateProps: RoutedTimelineUpdateProps | undefined
): Promise<RoutedTimeline[] | null> {
	if (!updateProps) {
		// First fetch
		updateProps = {
			invalidateStudio: true,
			timeline: (await Timeline.findOneAsync(args.studioId)) ?? null,
		}
	}

	// Prepare data for publication:

	if (updateProps.invalidateStudio) {
		// If studio changed, or this is the first run, then fetch the studio
		state.studio = await fetchStudioLight(args.studioId)
		state.routes = undefined
	}

	let invalidateTimeline = false

	if (updateProps.timeline === null) {
		state.timeline = undefined
		invalidateTimeline = true
	} else if (updateProps.timeline) {
		if (state.timelineGenerated && state.timelineGenerated > Date.now() + 10000) {
			// Take height for something going really really wrong with the generated time,
			// like if a NTP-sync sets it to 50 years into the future or something...
			logger.warn(
				`Existing timeline is from the future, resetting time: ${new Date(
					state.timelineGenerated
				).toISOString()}`
			)
			state.timelineGenerated = 0
		}

		if (!state.timeline || !state.timelineGenerated || state.timelineGenerated <= updateProps.timeline.generated) {
			state.timeline = updateProps.timeline
			invalidateTimeline = true
		} else {
			// Hm, the generated is actually older than what we've already sent
			// Ignore the incoming timline
			logger.warn('Incoming timeline is older than the last sent timeline, rejecting the update')
		}
	}

	if (!state.studio) {
		// Looks like studio doesn't exist
		return []
	}

	if (!state.routes) {
		// Routes need recalculating
		state.routes = getActiveRoutes(applyAndValidateOverrides(state.studio.routeSetsWithOverrides).obj)
		invalidateTimeline = true
	}

	if (invalidateTimeline) {
		// Something changed, so regenerate the timeline
		state.timelineHash = state.timeline?.timelineHash ?? getRandomId<TimelineHash>()
		state.timelineGenerated = state.timeline?.generated ?? 0
		const timeline = state.timeline ? deserializeTimelineBlob(state.timeline.timelineBlob) : []
		state.routedTimeline = serializeTimelineBlob(getRoutedTimeline(timeline, state.routes))
	} else {
		// Nothing was invalidated
		return null
	}

	// Return the new data
	return [
		literal<RoutedTimeline>({
			_id: args.studioId,
			mappingsHash: state.studio.mappingsHash,
			timelineHash: state.timelineHash,
			timelineBlob: state.routedTimeline,
			generated: state.timeline?.generated ?? Date.now(),
		}),
	]
}

/** Create an observer for each publication, to simplify the stop conditions */
async function createObserverForTimelinePublication(pub: CustomPublish<RoutedTimeline>, studioId: StudioId) {
	await setUpOptimizedObserverArray<
		RoutedTimeline,
		RoutedTimelineArgs,
		RoutedTimelineState,
		RoutedTimelineUpdateProps
	>(
		`${PeripheralDevicePubSubCollectionsNames.studioTimeline}_${studioId}`,
		{ studioId },
		setupTimelinePublicationObservers,
		manipulateTimelinePublicationData,
		pub,
		0 // ms
	)
}
