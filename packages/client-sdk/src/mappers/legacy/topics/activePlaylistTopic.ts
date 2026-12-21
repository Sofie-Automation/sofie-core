import { ActivePlaylistEvent } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType } from '#client-sdk/contracts/entities.js'
import type { Snapshot } from '#client-sdk/mappers/legacy/snapshot.js'
import { TopicMapper } from '#client-sdk/mappers/legacy/topicMapper.js'

/** Adds the status of the active playlist to that playlist. */
export class ActivePlaylistTopic extends TopicMapper<'activePlaylist'> {
	constructor() {
		super('activePlaylist', [EntityType.PLAYLIST])
	}

	protected map({ id, timing, quickLoop, publicData, playoutState }: ActivePlaylistEvent, snapshot: Snapshot): void {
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
	}
}
