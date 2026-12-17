import { ActivePlaylistEvent } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType } from '#client-sdk/contracts/entities.js'
import type { Snapshot } from '#client-sdk/mappers/legacy/snapshot.js'
import { TopicMapper } from '#client-sdk/mappers/legacy/topicMapper.js'

/** Adds the status of the active playlist to that playlist, and the countdowns of the part on air to that part. */
export class ActivePlaylistTopic extends TopicMapper<'activePlaylist'> {
	constructor() {
		super('activePlaylist', [EntityType.PLAYLIST, EntityType.PART])
	}

	protected map(
		{ id, timing, quickLoop, publicData, playoutState, currentPart }: ActivePlaylistEvent,
		snapshot: Snapshot
	): void {
		this.playlistId = id
		// No id: no playlist is active.
		if (id === null) return

		const { timingMode: mode, ...playlistTiming } = timing
		snapshot.enrich(EntityType.PLAYLIST, id, {
			timing: { mode, ...playlistTiming },
			quickLoop,
			publicData,
			playoutState,
		})

		// The rest of the timing of currentSegment and currentPart is left out: resolvedPlaylist and segments send it for every part and segment.
		if (currentPart) {
			const { remaining, freezeCountdown } = currentPart.timing
			snapshot.enrich(EntityType.PART, currentPart.id, { timing: { remaining, freezeCountdown } })
		}
	}
}
