import { describe, it, expect } from 'vitest'
import { ActivePlaylistTopic } from '../activePlaylistTopic.js'
import {
	makeMockHandlers,
	makeMockLogger,
	makeMockSubscriber,
	makeTestPlaylist,
	makeTestShowStyleBase,
	makeTestTimingStates,
	constantMs,
} from './utils.js'
import { ShowStyleBaseExt } from '../../collections/showStyleBaseHandler.js'
import { SelectedPartInstances } from '../../collections/partInstancesHandler.js'
import { protectString, unprotectString, unprotectStringArray } from '@sofie-automation/server-core-integration'
import type { PartialDeep } from 'type-fest'
import { literal } from '@sofie-automation/corelib/dist/lib'
import { DBPartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import { DBSegment } from '@sofie-automation/corelib/dist/dataModel/Segment'
import { CountdownType } from '@sofie-automation/blueprints-integration'
import {
	ActivePlaylistEvent,
	ActivePlaylistTimingMode,
	SegmentCountdownType,
} from '@sofie-automation/live-status-gateway-api'
import {
	PartId,
	PartInstanceId,
	RundownPlaylistActivationId,
	SegmentId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'

const DEFAULT_UNCONFIGURED_T_TIMERS: ActivePlaylistEvent['tTimers'] = [
	{ index: 1, label: '', configured: false, mode: null, state: null, projected: null, anchorPartId: null },
	{ index: 2, label: '', configured: false, mode: null, state: null, projected: null, anchorPartId: null },
	{ index: 3, label: '', configured: false, mode: null, state: null, projected: null, anchorPartId: null },
]

function makeEmptyTestPartInstances(): SelectedPartInstances {
	return {
		previous: [],
		current: undefined,
		firstInSegmentPlayout: undefined,
		inCurrentSegment: [],
		next: undefined,
	}
}

describe('ActivePlaylistTopic', () => {
	it('notifies subscribers', async () => {
		const handlers = makeMockHandlers()
		const topic = new ActivePlaylistTopic(makeMockLogger(), handlers)
		const mockSubscriber = makeMockSubscriber()

		const playlist = makeTestPlaylist()
		playlist.activationId = protectString<RundownPlaylistActivationId>('somethingRandom')
		handlers.playlistHandler.notify(playlist)

		const testShowStyleBase = makeTestShowStyleBase()
		handlers.showStyleBaseHandler.notify(testShowStyleBase as ShowStyleBaseExt)

		const testPartInstancesMap = makeEmptyTestPartInstances()
		handlers.partInstancesHandler.notify(testPartInstancesMap)

		topic.addSubscriber(mockSubscriber)

		const expectedStatus: ActivePlaylistEvent = {
			event: 'activePlaylist',
			name: playlist.name,
			id: unprotectString(playlist._id),
			externalId: 'NCS_PLAYLIST_1',
			currentPart: null,
			nextPart: null,
			currentSegment: null,
			rundownIds: unprotectStringArray(playlist.rundownIdsInOrder),
			publicData: undefined,
			timing: {
				timingMode: ActivePlaylistTimingMode.NONE,
			},
			quickLoop: undefined,
			tTimers: DEFAULT_UNCONFIGURED_T_TIMERS,
		}

		// eslint-disable-next-line @typescript-eslint/unbound-method
		expect(mockSubscriber.send).toHaveBeenCalledTimes(1)
		expect(JSON.parse(mockSubscriber.send.mock.calls[0][0] as string)).toMatchObject(
			JSON.parse(JSON.stringify(expectedStatus))
		)
	})

	it('provides segment and part', async () => {
		const handlers = makeMockHandlers()
		const topic = new ActivePlaylistTopic(makeMockLogger(), handlers)
		const mockSubscriber = makeMockSubscriber()

		const currentPartInstanceId = 'CURRENT_PART_INSTANCE_ID'

		const playlist = makeTestPlaylist()
		playlist.activationId = protectString<RundownPlaylistActivationId>('somethingRandom')
		playlist.currentPartInfo = {
			consumesQueuedSegmentId: false,
			manuallySelected: false,
			partInstanceId: protectString<PartInstanceId>(currentPartInstanceId),
			rundownId: playlist.rundownIdsInOrder[0],
		}
		handlers.playlistHandler.notify(playlist)

		const testShowStyleBase = makeTestShowStyleBase()
		const segment1id = protectString<SegmentId>('SEGMENT_1')
		handlers.showStyleBaseHandler.notify(testShowStyleBase as ShowStyleBaseExt)
		const part1: Partial<DBPart> = {
			_id: protectString<PartId>('PART_1'),
			title: 'Test Part',
			segmentId: segment1id,
			expectedDurationWithTransition: 10000,
			expectedDuration: 10000,
			publicData: { b: 'c' },
		}
		const testPartInstances: PartialDeep<SelectedPartInstances> = {
			current: {
				_id: protectString<PartInstanceId>(currentPartInstanceId),
				part: part1,
				timings: { plannedStartedPlayback: 1600000060000 },
				segmentId: segment1id,
			},
			firstInSegmentPlayout: {},
			inCurrentSegment: [
				literal<PartialDeep<DBPartInstance>>({
					_id: protectString<PartInstanceId>(currentPartInstanceId),
					part: part1,
					timings: { plannedStartedPlayback: 1600000060000 },
				}),
			] as DBPartInstance[],
		}
		handlers.partInstancesHandler.notify(testPartInstances as SelectedPartInstances)

		handlers.partsHandler.notify([part1] as DBPart[])

		// Sofie resolves the durations and publishes them; the gateway does no timing arithmetic
		handlers.playlistTimingStatesHandler.notify(
			makeTestTimingStates({
				playlist: { remainingOnCurrentPart: { paused: true, duration: 10000, resumesAt: 1600000060000 } },
				segments: {
					SEGMENT_1: {
						plannedDuration: constantMs(10000),
						remaining: { paused: true, duration: 10000, resumesAt: 1600000060000 },
						parts: { PART_1: { expectedDuration: constantMs(10000) } },
					},
				},
			})
		)

		handlers.segmentHandler.notify({
			_id: segment1id,
		} as DBSegment)

		topic.addSubscriber(mockSubscriber)

		const expectedStatus: ActivePlaylistEvent = {
			event: 'activePlaylist',
			name: playlist.name,
			id: unprotectString(playlist._id),
			externalId: 'NCS_PLAYLIST_1',
			currentPart: {
				id: 'PART_1',
				name: 'Test Part',
				segmentId: 'SEGMENT_1',
				createdByAdLib: false,
				timing: { startTime: 1600000060000, expectedDurationMs: 10000, projectedEndTime: 1600000070000 },
				pieces: [],
				autoNext: undefined,
				publicData: { b: 'c' },
			},
			nextPart: null,
			currentSegment: {
				id: 'SEGMENT_1',
				timing: {
					expectedDurationMs: 10000,
					projectedEndTime: 1600000070000,
				},
				parts: [
					{
						id: 'PART_1',
						name: 'Test Part',
						createdByAdLib: false,
						timing: {
							expectedDurationMs: 10000,
						},
						autoNext: undefined,
					},
				],
			},
			rundownIds: unprotectStringArray(playlist.rundownIdsInOrder),
			publicData: { a: 'b' },
			timing: {
				timingMode: ActivePlaylistTimingMode.NONE,
			},
			quickLoop: undefined,
			tTimers: DEFAULT_UNCONFIGURED_T_TIMERS,
		}

		// eslint-disable-next-line @typescript-eslint/unbound-method
		expect(mockSubscriber.send).toHaveBeenCalledTimes(1)
		expect(JSON.parse(mockSubscriber.send.mock.calls[0][0] as string)).toMatchObject(
			JSON.parse(JSON.stringify(expectedStatus))
		)
	})

	it('marks adlib-created parts in active playlist status', async () => {
		const handlers = makeMockHandlers()
		const topic = new ActivePlaylistTopic(makeMockLogger(), handlers)
		const mockSubscriber = makeMockSubscriber()

		const currentPartInstanceId = 'CURRENT_PART_INSTANCE_ID'
		const nextPartInstanceId = 'NEXT_PART_INSTANCE_ID'

		const playlist = makeTestPlaylist()
		playlist.activationId = protectString<RundownPlaylistActivationId>('somethingRandom')
		playlist.currentPartInfo = {
			consumesQueuedSegmentId: false,
			manuallySelected: false,
			partInstanceId: protectString<PartInstanceId>(currentPartInstanceId),
			rundownId: playlist.rundownIdsInOrder[0],
		}
		playlist.nextPartInfo = {
			consumesQueuedSegmentId: false,
			manuallySelected: false,
			partInstanceId: protectString<PartInstanceId>(nextPartInstanceId),
			rundownId: playlist.rundownIdsInOrder[0],
		}
		handlers.playlistHandler.notify(playlist)

		const testShowStyleBase = makeTestShowStyleBase()
		handlers.showStyleBaseHandler.notify(testShowStyleBase as ShowStyleBaseExt)

		const segment1id = protectString<SegmentId>('SEGMENT_1')
		const currentPart: Partial<DBPart> = {
			_id: protectString<PartId>('PART_1'),
			title: 'Current AdLib Part',
			segmentId: segment1id,
			expectedDurationWithTransition: 10000,
			expectedDuration: 10000,
		}
		const nextPart: Partial<DBPart> = {
			_id: protectString<PartId>('PART_2'),
			title: 'Next AdLib Part',
			segmentId: segment1id,
			expectedDurationWithTransition: 8000,
			expectedDuration: 8000,
		}
		const testPartInstances: PartialDeep<SelectedPartInstances> = {
			current: {
				_id: protectString<PartInstanceId>(currentPartInstanceId),
				part: currentPart,
				segmentId: segment1id,
				orphaned: 'adlib-part',
			},
			next: {
				_id: protectString<PartInstanceId>(nextPartInstanceId),
				part: nextPart,
				segmentId: segment1id,
				orphaned: 'adlib-part',
			},
			firstInSegmentPlayout: {},
			inCurrentSegment: [
				literal<PartialDeep<DBPartInstance>>({
					_id: protectString<PartInstanceId>(currentPartInstanceId),
					part: currentPart,
					segmentId: segment1id,
					orphaned: 'adlib-part',
				}),
			] as DBPartInstance[],
		}
		handlers.partInstancesHandler.notify(testPartInstances as SelectedPartInstances)
		handlers.partsHandler.notify([currentPart as DBPart, nextPart as DBPart])
		handlers.segmentHandler.notify({
			_id: segment1id,
		} as DBSegment)

		topic.addSubscriber(mockSubscriber)

		const sentStatus = JSON.parse(mockSubscriber.send.mock.calls[0][0] as string) as ActivePlaylistEvent
		expect(sentStatus.currentPart?.createdByAdLib).toBe(true)
		expect(sentStatus.nextPart?.createdByAdLib).toBe(true)
		expect(sentStatus.currentSegment?.parts[0].createdByAdLib).toBe(true)
	})

	it('provides segment and part with segment timing', async () => {
		const handlers = makeMockHandlers()
		const topic = new ActivePlaylistTopic(makeMockLogger(), handlers)
		const mockSubscriber = makeMockSubscriber()

		const currentPartInstanceId = 'CURRENT_PART_INSTANCE_ID'

		const playlist = makeTestPlaylist()
		playlist.activationId = protectString<RundownPlaylistActivationId>('somethingRandom')
		playlist.currentPartInfo = {
			consumesQueuedSegmentId: false,
			manuallySelected: false,
			partInstanceId: protectString<PartInstanceId>(currentPartInstanceId),
			rundownId: playlist.rundownIdsInOrder[0],
		}
		handlers.playlistHandler.notify(playlist)

		const testShowStyleBase = makeTestShowStyleBase()
		handlers.showStyleBaseHandler.notify(testShowStyleBase as ShowStyleBaseExt)

		const segment1id = protectString<SegmentId>('SEGMENT_1')
		const part1: Partial<DBPart> = {
			_id: protectString<PartId>('PART_1'),
			title: 'Test Part',
			segmentId: protectString<SegmentId>('SEGMENT_1'),
			expectedDurationWithTransition: 10000,
			expectedDuration: 10000,
			publicData: { b: 'c' },
		}
		const currentPartInstance = {
			_id: protectString<PartInstanceId>(currentPartInstanceId),
			part: part1,
			timings: { plannedStartedPlayback: 1600000060000 },
			segmentId: segment1id,
		}
		const testPartInstances: PartialDeep<SelectedPartInstances> = {
			current: currentPartInstance,
			firstInSegmentPlayout: currentPartInstance,
			inCurrentSegment: [
				literal<PartialDeep<DBPartInstance>>({
					_id: protectString<PartInstanceId>(currentPartInstanceId),
					part: part1,
					timings: { plannedStartedPlayback: 1600000060000 },
				}),
			] as DBPartInstance[],
		}
		handlers.partInstancesHandler.notify(testPartInstances as SelectedPartInstances)

		handlers.partsHandler.notify([part1] as DBPart[])

		// Sofie resolves the durations and publishes them; the gateway does no timing arithmetic
		handlers.playlistTimingStatesHandler.notify(
			makeTestTimingStates({
				playlist: { remainingOnCurrentPart: { paused: true, duration: 10000, resumesAt: 1600000060000 } },
				segments: {
					SEGMENT_1: {
						plannedDuration: constantMs(12300),
						remaining: { paused: true, duration: 12300, resumesAt: 1600000060000 },
						parts: { PART_1: { expectedDuration: constantMs(10000) } },
					},
				},
			})
		)

		handlers.segmentHandler.notify({
			_id: segment1id,
			segmentTiming: { budgetDuration: 12300, countdownType: CountdownType.SEGMENT_BUDGET_DURATION },
		} as DBSegment)

		topic.addSubscriber(mockSubscriber)

		const expectedStatus: ActivePlaylistEvent = {
			event: 'activePlaylist',
			name: playlist.name,
			id: unprotectString(playlist._id),
			externalId: 'NCS_PLAYLIST_1',
			currentPart: {
				id: 'PART_1',
				name: 'Test Part',
				segmentId: 'SEGMENT_1',
				createdByAdLib: false,
				timing: { startTime: 1600000060000, expectedDurationMs: 10000, projectedEndTime: 1600000070000 },
				pieces: [],
				autoNext: undefined,
				publicData: { b: 'c' },
			},
			nextPart: null,
			currentSegment: {
				id: 'SEGMENT_1',
				timing: {
					expectedDurationMs: 10000,
					budgetDurationMs: 12300,
					projectedEndTime: 1600000072300,
					countdownType: SegmentCountdownType.SEGMENT_BUDGET_DURATION,
				},
				parts: [
					{
						id: 'PART_1',
						name: 'Test Part',
						createdByAdLib: false,
						timing: {
							expectedDurationMs: 10000,
						},
						autoNext: undefined,
					},
				],
			},
			rundownIds: unprotectStringArray(playlist.rundownIdsInOrder),
			publicData: { a: 'b' },
			timing: {
				timingMode: ActivePlaylistTimingMode.NONE,
			},
			quickLoop: undefined,
			tTimers: DEFAULT_UNCONFIGURED_T_TIMERS,
		}

		// eslint-disable-next-line @typescript-eslint/unbound-method
		expect(mockSubscriber.send).toHaveBeenCalledTimes(1)
		expect(JSON.parse(mockSubscriber.send.mock.calls[0][0] as string)).toMatchObject(
			JSON.parse(JSON.stringify(expectedStatus))
		)
	})

	it('maps a configured t-timer', async () => {
		const handlers = makeMockHandlers()
		const topic = new ActivePlaylistTopic(makeMockLogger(), handlers)
		const mockSubscriber = makeMockSubscriber()

		const playlist = makeTestPlaylist()
		playlist.activationId = protectString<RundownPlaylistActivationId>('somethingRandom')
		playlist.tTimers = [
			{
				index: 1,
				label: 'Segment Timer',
				mode: { type: 'countdown', duration: 120000, stopAtZero: true },
				state: { paused: false, zeroTime: 1706371920000, pauseTime: null },
				projectedState: undefined,
				anchorPartId: undefined,
			},
			{ index: 2, label: '', mode: null, state: null },
			{ index: 3, label: '', mode: null, state: null },
		] as any
		handlers.playlistHandler.notify(playlist)

		const testShowStyleBase = makeTestShowStyleBase()
		handlers.showStyleBaseHandler.notify(testShowStyleBase as ShowStyleBaseExt)

		const testPartInstancesMap = makeEmptyTestPartInstances()
		handlers.partInstancesHandler.notify(testPartInstancesMap)

		topic.addSubscriber(mockSubscriber)

		// eslint-disable-next-line @typescript-eslint/unbound-method
		expect(mockSubscriber.send).toHaveBeenCalledTimes(1)
		const emitted = JSON.parse(mockSubscriber.send.mock.calls[0][0] as string) as ActivePlaylistEvent
		expect(emitted.tTimers[0]).toMatchObject({
			index: 1,
			label: 'Segment Timer',
			configured: true,
			mode: { type: 'countdown', duration: 120000, stopAtZero: true },
			state: { paused: false, zeroTime: 1706371920000, pauseTime: null },
			projected: null,
			anchorPartId: null,
		})
		expect(emitted.tTimers[1]).toMatchObject({
			index: 2,
			label: '',
			configured: false,
			mode: null,
			state: null,
		})
	})
})
