import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { protectString } from '@sofie-automation/server-core-integration'
import { PieceInstance } from '@sofie-automation/corelib/dist/dataModel/PieceInstance'
import { DBPartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import { PieceLifespan } from '@sofie-automation/blueprints-integration'
import { PieceInstancesHandler, SelectedPieceInstances } from '../pieceInstancesHandler.js'
import { makeMockHandlers, makeMockLogger, makeTestPlaylist } from '../../topics/__tests__/utils.js'
import { CoreHandler } from '../../coreHandler.js'
import { CollectionHandlers } from '../../liveStatusServer.js'
import { SelectedPartInstances } from '../partInstancesHandler.js'
import { ShowStyleBaseExt } from '../showStyleBaseHandler.js'

const NOW = 100_000
const PREVIOUS_ID = 'PREVIOUS_PART_INSTANCE'
const CURRENT_ID = 'CURRENT_PART_INSTANCE'

function makeMockCoreHandler(pieceInstances: PieceInstance[]): CoreHandler {
	return {
		studioId: protectString('STUDIO_1'),
		core: {
			getCollection: () => ({
				find: (selector: { partInstanceId: PieceInstance['partInstanceId'] }) =>
					pieceInstances.filter((pieceInstance) => pieceInstance.partInstanceId === selector.partInstanceId),
			}),
		},
		setupSubscription: async () => protectString('SUBSCRIPTION_1'),
		setupObserver: () => ({ stop: vi.fn() }),
		unsubscribe: vi.fn(),
	} as unknown as CoreHandler
}

function makePartInstance(
	id: string,
	timings: DBPartInstance['timings'],
	partPlayoutTimings?: Partial<DBPartInstance['partPlayoutTimings']>
): DBPartInstance {
	return {
		_id: protectString(id),
		timings,
		partPlayoutTimings,
	} as unknown as DBPartInstance
}

function makePieceInstance(
	id: string,
	partInstanceId: string,
	sourceLayerId: string,
	options: { lifespan?: PieceLifespan; infiniteInstanceId?: string; fromPreviousPart?: boolean } = {}
): PieceInstance {
	return {
		_id: protectString(id),
		partInstanceId: protectString(partInstanceId),
		piece: {
			_id: protectString(`piece_${id}`),
			name: id,
			sourceLayerId,
			outputLayerId: 'pgm',
			// open-ended: no duration
			enable: { start: 0 },
			lifespan: options.lifespan ?? PieceLifespan.WithinPart,
		},
		infinite: options.infiniteInstanceId
			? {
					infinitePieceId: protectString(`piece_${options.infiniteInstanceId}`),
					infiniteInstanceId: protectString(options.infiniteInstanceId),
					infiniteInstanceIndex: options.fromPreviousPart ? 1 : 0,
					fromPreviousPart: !!options.fromPreviousPart,
				}
			: undefined,
	} as unknown as PieceInstance
}

async function flushPromises() {
	for (let i = 0; i < 5; i++) await Promise.resolve()
}

async function setup(options: { pieceInstances: PieceInstance[]; previous: DBPartInstance; current: DBPartInstance }) {
	const handlers = makeMockHandlers()
	const handler = new PieceInstancesHandler(makeMockLogger(), makeMockCoreHandler(options.pieceInstances))
	handler.init(handlers)
	const subscriber = vi.fn<(pieceInstances: SelectedPieceInstances | undefined) => void>()
	handler.subscribe(subscriber)

	notifyHandlers(handlers, options.previous, options.current)
	await flushPromises()

	const activeIds = () => subscriber.mock.lastCall?.[0]?.active.map((pieceInstance) => String(pieceInstance._id))
	return { handler, handlers, subscriber, activeIds }
}

function notifyHandlers(handlers: CollectionHandlers, previous: DBPartInstance, current: DBPartInstance) {
	handlers.showStyleBaseHandler.notify({ sourceLayers: {} } as unknown as ShowStyleBaseExt)
	handlers.partInstancesHandler.notify({ previous: [previous], current } as unknown as SelectedPartInstances)

	const playlist = makeTestPlaylist()
	playlist.activationId = protectString('ACTIVATION')
	playlist.previousPartsInfo = [
		{
			partInstanceId: protectString(PREVIOUS_ID),
			rundownId: playlist.rundownIdsInOrder[0],
			manuallySelected: false,
			consumesQueuedSegmentId: false,
		},
	]
	playlist.currentPartInfo = {
		partInstanceId: protectString(CURRENT_ID),
		rundownId: playlist.rundownIdsInOrder[0],
		manuallySelected: false,
		consumesQueuedSegmentId: false,
	}
	handlers.playlistHandler.notify(playlist)
}

describe('PieceInstancesHandler active pieces of previous parts', () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: NOW })
	})
	afterEach(() => {
		vi.useRealTimers()
	})

	const twoPartsOnOneLayer = [
		makePieceInstance('previous_cam', PREVIOUS_ID, 'cam'),
		makePieceInstance('current_cam', CURRENT_ID, 'cam'),
	]

	it('excludes pieces of a previous part that has stopped playing', async () => {
		const { handler, activeIds } = await setup({
			pieceInstances: twoPartsOnOneLayer,
			previous: makePartInstance(PREVIOUS_ID, {
				plannedStartedPlayback: NOW - 20_000,
				plannedStoppedPlayback: NOW - 5_000,
			}),
			current: makePartInstance(CURRENT_ID, { plannedStartedPlayback: NOW - 5_000 }, { fromPartRemaining: 0 }),
		})

		expect(activeIds()).toEqual(['current_cam'])
		handler.close()
	})

	it('includes pieces of an overlapping previous part until it stops playing', async () => {
		const { handler, subscriber, activeIds } = await setup({
			pieceInstances: twoPartsOnOneLayer,
			previous: makePartInstance(PREVIOUS_ID, {
				plannedStartedPlayback: NOW - 20_000,
				plannedStoppedPlayback: NOW + 1_000,
			}),
			current: makePartInstance(CURRENT_ID, { plannedStartedPlayback: NOW - 500 }, { fromPartRemaining: 1_500 }),
		})

		expect(activeIds()).toEqual(['current_cam', 'previous_cam'])

		const callCount = subscriber.mock.calls.length
		vi.advanceTimersByTime(999)
		expect(subscriber).toHaveBeenCalledTimes(callCount)

		// No other update arrives, the handler re-evaluates by itself
		vi.advanceTimersByTime(1)
		expect(activeIds()).toEqual(['current_cam'])
		handler.close()
	})

	it('keeps the overlap of a single playout gateway, whose plannedStoppedPlayback excludes it', async () => {
		const { handler, activeIds } = await setup({
			pieceInstances: twoPartsOnOneLayer,
			// plannedStoppedPlayback was set to the reported start of the current part
			previous: makePartInstance(PREVIOUS_ID, {
				plannedStartedPlayback: NOW - 20_000,
				plannedStoppedPlayback: NOW - 500,
			}),
			current: makePartInstance(CURRENT_ID, { plannedStartedPlayback: NOW - 500 }, { fromPartRemaining: 1_500 }),
		})

		expect(activeIds()).toEqual(['current_cam', 'previous_cam'])

		vi.advanceTimersByTime(1_000)
		expect(activeIds()).toEqual(['current_cam'])
		handler.close()
	})

	it('includes pieces of the previous part while the take has not gone on air yet', async () => {
		const { handler, activeIds } = await setup({
			pieceInstances: twoPartsOnOneLayer,
			previous: makePartInstance(PREVIOUS_ID, { plannedStartedPlayback: NOW - 20_000 }),
			current: makePartInstance(CURRENT_ID, {}, { fromPartRemaining: 0 }),
		})

		expect(activeIds()).toContain('previous_cam')
		handler.close()
	})

	it('reports an infinite continued into the current part once', async () => {
		const pieceInstances = [
			makePieceInstance('previous_inf', PREVIOUS_ID, 'inf', {
				lifespan: PieceLifespan.OutOnRundownChange,
				infiniteInstanceId: 'INF_1',
			}),
			makePieceInstance('current_inf', CURRENT_ID, 'inf', {
				lifespan: PieceLifespan.OutOnRundownChange,
				infiniteInstanceId: 'INF_1',
				fromPreviousPart: true,
			}),
		]

		const stopped = await setup({
			pieceInstances,
			previous: makePartInstance(PREVIOUS_ID, {
				plannedStartedPlayback: NOW - 20_000,
				plannedStoppedPlayback: NOW - 5_000,
			}),
			current: makePartInstance(CURRENT_ID, { plannedStartedPlayback: NOW - 5_000 }, { fromPartRemaining: 0 }),
		})
		expect(stopped.activeIds()).toEqual(['current_inf'])
		stopped.handler.close()

		// Also while the previous part is still overlapping, like on the timeline
		const overlapping = await setup({
			pieceInstances,
			previous: makePartInstance(PREVIOUS_ID, {
				plannedStartedPlayback: NOW - 20_000,
				plannedStoppedPlayback: NOW + 1_000,
			}),
			current: makePartInstance(CURRENT_ID, { plannedStartedPlayback: NOW - 500 }, { fromPartRemaining: 1_500 }),
		})
		expect(overlapping.activeIds()).toEqual(['current_inf'])
		overlapping.handler.close()
	})

	it('cancels the scheduled re-evaluation when the subscription stops', async () => {
		const { handlers, subscriber } = await setup({
			pieceInstances: twoPartsOnOneLayer,
			previous: makePartInstance(PREVIOUS_ID, {
				plannedStartedPlayback: NOW - 20_000,
				plannedStoppedPlayback: NOW + 1_000,
			}),
			current: makePartInstance(CURRENT_ID, { plannedStartedPlayback: NOW - 500 }, { fromPartRemaining: 1_500 }),
		})
		expect(vi.getTimerCount()).toBe(1)

		handlers.playlistHandler.notify(undefined)
		expect(vi.getTimerCount()).toBe(0)
		expect(subscriber.mock.lastCall?.[0]?.active).toEqual([])
	})
})
