import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render } from '@testing-library/react'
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

/** The documents the mocked collection holds, by id */
const publishedDocs = new Map<unknown, TimingStateDoc>()

vi.mock('../../../Collections.js', () => ({
	PlaylistTimingStates: {
		findOne: (id: unknown) => publishedDocs.get(id),
	},
}))
// The reactive layer is not what is under test here, so run the tracked function directly
vi.mock('../../../../lib/ReactMeteorData/ReactMeteorData.js', () => ({
	useTracker: (fn: () => unknown) => fn(),
}))
vi.mock('../../../../lib/systemTime.js', () => ({
	getCurrentTime: () => NOW,
}))
vi.mock('../../../RundownPlaylistContext.js', () => ({
	useRundownPlaylistId: () => PLAYLIST_ID,
}))

import { HeaderFreezeFrameIcon } from '../HeaderFreezeFrameIcon.js'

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

function renderIcon(partInstanceId = PART_INSTANCE_ID) {
	const { container } = render(<HeaderFreezeFrameIcon partInstanceId={partInstanceId} />)
	return {
		hasSnowflake: !!container.querySelector('.freeze-frame-icon'),
		countdown: container.querySelector('.freeze-frame-countdown')?.textContent ?? null,
	}
}

describe('HeaderFreezeFrameIcon', () => {
	beforeEach(() => {
		publishedDocs.clear()
	})

	it('shows the snowflake and the time until the clip freezes', () => {
		publishFreezeAt(NOW + 12500)

		expect(renderIcon()).toEqual({ hasSnowflake: true, countdown: '00:13' })
	})

	it('shows the snowflake alone once the clip has frozen', () => {
		publishFreezeAt(NOW - 1000)

		expect(renderIcon()).toEqual({ hasSnowflake: true, countdown: null })
	})

	it('shows nothing when the clip does not freeze', () => {
		publishFreezeAt(undefined)

		expect(renderIcon()).toEqual({ hasSnowflake: false, countdown: null })
	})

	it("shows nothing from another part's published timing", () => {
		publishFreezeAt(NOW + 12500)

		expect(renderIcon(protectString('partInstanceTakenSince'))).toEqual({ hasSnowflake: false, countdown: null })
	})
})
