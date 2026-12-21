import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, act } from '@testing-library/react'
import { protectString } from '@sofie-automation/shared-lib/dist/lib/protectedString'
import { PlaylistTimingType } from '@sofie-automation/blueprints-integration'
import type { PartInstanceId, RundownPlaylistId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import {
	getPlaylistTimingStateDocId,
	type PlaylistTimingStateDoc,
	type TimingStateDoc,
} from '@sofie-automation/corelib/dist/dataModel/TimingState'

const NOW = 100000
const PLAYLIST_ID = protectString<RundownPlaylistId>('playlist0')
const PART_INSTANCE_ID = protectString<PartInstanceId>('partInstance0')

/** What the mocked system clock reads */
let currentTime = NOW

/** The documents the mocked collection holds, by id */
const publishedDocs = new Map<unknown, TimingStateDoc>()

vi.mock('../../Collections.js', () => ({
	PlaylistTimingStates: {
		findOne: (id: unknown) => publishedDocs.get(id),
	},
}))
// The reactive layer is not what is under test here, so run the tracked function directly
vi.mock('../../../lib/ReactMeteorData/ReactMeteorData.js', () => ({
	useTracker: (fn: () => unknown) => fn(),
	useSubscription: () => true,
}))
vi.mock('../../../lib/systemTime.js', () => ({
	getCurrentTime: () => currentTime,
}))

import { PieceFreezeContainer } from '../ClockViewPieceIcons/ClockViewFreezeCount.js'
import { RundownTiming } from '../../RundownView/RundownTiming/RundownTiming.js'

/** Publish the playlist's document, with the on-air part's clip freezing at this moment */
function publishFreezeAt(freezesAt: number | undefined): void {
	const doc: PlaylistTimingStateDoc = {
		_id: getPlaylistTimingStateDocId(PLAYLIST_ID),
		type: 'playlist',
		playlistId: PLAYLIST_ID,
		timingType: PlaylistTimingType.None,
		currentPartWillAutoNext: false,
		currentPartInstanceId: PART_INSTANCE_ID,
		partCountdownBase: { paused: true, duration: 0 },
	}
	if (freezesAt !== undefined) doc.freezeCountdown = { paused: false, zeroTime: freezesAt, pauseTime: freezesAt }
	publishedDocs.set(doc._id, doc)
}

/** Move the clock on, and send the high-resolution tick that RundownTimingProvider sends on each frame */
function advanceClockTo(time: number): void {
	currentTime = time
	act(() => {
		window.dispatchEvent(
			new CustomEvent(RundownTiming.Events.timeupdateHighResolution, { detail: { currentTime: time } })
		)
	})
}

describe('PieceFreezeContainer', () => {
	beforeEach(() => {
		currentTime = NOW
		publishedDocs.clear()
	})

	it('counts down to the published freeze as the clock moves, at its own second', () => {
		// the clip freezes in 12.5 s
		publishFreezeAt(NOW + 12500)
		const { container } = render(<PieceFreezeContainer playlistId={PLAYLIST_ID} partInstanceId={PART_INSTANCE_ID} />)
		expect(container.textContent).toBe('00:13')

		// 11.9 s to the freeze
		advanceClockTo(NOW + 600)
		expect(container.textContent).toBe('00:12')
	})

	it('shows nothing once the clip has frozen, or when it does not freeze', () => {
		publishFreezeAt(NOW - 1000)
		const frozen = render(<PieceFreezeContainer playlistId={PLAYLIST_ID} partInstanceId={PART_INSTANCE_ID} />)
		expect(frozen.container.textContent).toBe('')
		frozen.unmount()

		publishFreezeAt(undefined)
		const none = render(<PieceFreezeContainer playlistId={PLAYLIST_ID} partInstanceId={PART_INSTANCE_ID} />)
		expect(none.container.textContent).toBe('')
	})

	it("shows nothing from another part's published timing", () => {
		publishFreezeAt(NOW + 12500)
		const { container } = render(
			<PieceFreezeContainer
				playlistId={PLAYLIST_ID}
				partInstanceId={protectString<PartInstanceId>('partInstanceTakenSince')}
			/>
		)
		expect(container.textContent).toBe('')
	})
})
