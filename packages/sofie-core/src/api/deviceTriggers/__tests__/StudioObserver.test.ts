import { describe, expect, beforeEach, vi } from 'vitest'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import {
	RundownId,
	RundownPlaylistActivationId,
	RundownPlaylistId,
	ShowStyleBaseId,
	StudioId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'

import type { ContentCache as RundownContentCache } from '../reactiveContentCache'
import type { ContentCache as PieceInstancesContentCache } from '../reactiveContentCacheForPieceInstances'
import { runAllTimers } from '../../../__mocks__/helpers/timers'
import { test } from '../../../__mocks__/helpers/testLifetime'
import { createChildAbort } from '../../../lib/observerLifetime'

type OnChangedRundown = (cache: RundownContentCache) => () => void
type OnChangedPieceInstances = (cache: PieceInstancesContentCache) => () => void

let capturedRundownContentOnChanged: OnChangedRundown | undefined
let capturedPieceInstancesOnChanged: OnChangedPieceInstances | undefined

vi.mock('../../../publications/lib/observerChain', () => {
	const chain: any = {
		next: vi.fn(() => chain),
		end: vi.fn(() => undefined),
	}
	return {
		observerChain: vi.fn(() => chain),
	}
})

vi.mock('../RundownsObserver', () => {
	return {
		RundownsObserver: {
			create: vi.fn(
				async (
					_playlistId: RundownPlaylistId,
					signal: AbortSignal,
					onChanged: (ids: RundownId[], invocationSignal: AbortSignal) => Promise<void>
				) => {
					// Immediately drive the callback once, to emulate initial observer execution
					await onChanged([protectString<RundownId>('r0')], signal)
					return {}
				}
			),
		},
	}
})

vi.mock('../RundownContentObserver', () => {
	return {
		RundownContentObserver: {
			create: vi.fn(
				async (
					_playlistId: RundownPlaylistId,
					_showStyleBaseId: ShowStyleBaseId,
					_rundownIds: RundownId[],
					onChanged: OnChangedRundown,
					_signal: AbortSignal
				) => {
					capturedRundownContentOnChanged = onChanged
					return {}
				}
			),
		},
	}
})

vi.mock('../PieceInstancesObserver', () => {
	return {
		PieceInstancesObserver: {
			create: vi.fn(
				async (
					_activationId: RundownPlaylistActivationId,
					_showStyleBaseId: ShowStyleBaseId,
					onChanged: OnChangedPieceInstances,
					_signal: AbortSignal
				) => {
					capturedPieceInstancesOnChanged = onChanged
					return {}
				}
			),
		},
	}
})

describe('StudioObserver', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		capturedRundownContentOnChanged = undefined
		capturedPieceInstancesOnChanged = undefined
	})

	test('rundown deactivation regression: observer callbacks must not depend on `this` (private fields)', async ({
		lifetime,
	}) => {
		// Import after mocks are in place
		// eslint-disable-next-line n/file-extension-in-import
		const { StudioObserver } = await import('../StudioObserver.js')

		const studioId = protectString<StudioId>('studio0')
		const playlistId = protectString<RundownPlaylistId>('playlist0')
		const activationId = protectString<RundownPlaylistActivationId>('activation0')
		const rundownId = protectString<RundownId>('rundown0')
		const showStyleBaseId = protectString<ShowStyleBaseId>('showStyleBase0')

		const onRundownContentChanged = vi.fn((_ssbId: ShowStyleBaseId, _cache: RundownContentCache) => undefined)
		const onRundownContentGone = vi.fn()
		const onPieceInstancesChanged = vi.fn(
			(_ssbId: ShowStyleBaseId, _cache: PieceInstancesContentCache) => undefined
		)

		const scope = createChildAbort(lifetime)
		const observer = new StudioObserver(studioId, scope.signal, {
			onRundownContentChanged,
			onRundownContentGone,
			onPieceInstancesChanged,
		})

		// Prime state so updateShowStyle goes down the creation path
		;(observer as any).nextProps = {
			activePlaylistId: playlistId,
			activationId,
			currentRundownId: rundownId,
		}

		const state = {
			currentRundown: { _id: rundownId, showStyleBaseId },
			showStyleBase: { _id: showStyleBaseId },
		}

		// Trigger the debounced execution
		const ps: Promise<void> = (observer as any).updateShowStyle.call(state)

		// Flush debounce timers and any queued promises
		await vi.advanceTimersByTimeAsync(25)
		await runAllTimers()
		await ps

		// Ensure we captured callbacks from the two observers
		expect(capturedRundownContentOnChanged).toBeTruthy()
		expect(capturedPieceInstancesOnChanged).toBeTruthy()

		const mockRundownCache = {} as any as RundownContentCache
		const mockPieceInstancesCache = {} as any as PieceInstancesContentCache

		// Regression: invoke callbacks without a bound `this` (simulates lost context)
		expect(() => capturedRundownContentOnChanged!(mockRundownCache)).not.toThrow()
		expect(() => capturedPieceInstancesOnChanged!(mockPieceInstancesCache)).not.toThrow()

		// Ensure our handlers were called with expected args
		expect(onRundownContentChanged).toHaveBeenCalledWith(showStyleBaseId, mockRundownCache)
		expect(onPieceInstancesChanged).toHaveBeenCalledWith(showStyleBaseId, mockPieceInstancesCache)

		// Teardown is registered on the observer's signal rather than returned from the change handler
		expect(onRundownContentGone).not.toHaveBeenCalled()
		scope.abort()
		expect(onRundownContentGone).toHaveBeenCalledTimes(1)
	})

	test('aborting while the rundown content is being set up clears the triggers at that point', async ({
		lifetime,
	}) => {
		// eslint-disable-next-line n/file-extension-in-import
		const { StudioObserver } = await import('../StudioObserver.js')
		// eslint-disable-next-line n/file-extension-in-import
		const { RundownContentObserver } = await import('../RundownContentObserver.js')

		const rundownId = protectString<RundownId>('rundown0')
		const showStyleBaseId = protectString<ShowStyleBaseId>('showStyleBase0')

		// Hold the content setup open, so that the abort happens while it is in progress
		const setupStarted = Promise.withResolvers<void>()
		const finishSetup = Promise.withResolvers<void>()
		vi.mocked(RundownContentObserver.create).mockImplementationOnce(async () => {
			setupStarted.resolve()
			await finishSetup.promise
			return {} as any
		})

		const onRundownContentGone = vi.fn()
		const scope = createChildAbort(lifetime)
		const observer = new StudioObserver(protectString<StudioId>('studio0'), scope.signal, {
			onRundownContentChanged: vi.fn(),
			onRundownContentGone,
			onPieceInstancesChanged: vi.fn(),
		})
		;(observer as any).nextProps = {
			activePlaylistId: protectString<RundownPlaylistId>('playlist0'),
			activationId: protectString<RundownPlaylistActivationId>('activation0'),
			currentRundownId: rundownId,
		}

		;(observer as any).updateShowStyle.trigger({
			currentRundown: { _id: rundownId, showStyleBaseId },
			showStyleBase: { _id: showStyleBaseId },
		})
		await vi.advanceTimersByTimeAsync(25)
		await setupStarted.promise

		// Superseded before the setup finished: the triggers are cleared now, not once the stale setup completes
		// (by which time a replacement could have mounted its own)
		scope.abort()
		expect(onRundownContentGone).toHaveBeenCalledTimes(1)

		finishSetup.resolve()
		await runAllTimers()
		expect(onRundownContentGone).toHaveBeenCalledTimes(1)
	})
})
