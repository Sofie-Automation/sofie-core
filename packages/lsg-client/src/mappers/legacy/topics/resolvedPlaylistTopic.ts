import type { ResolvedPlaylistEvent } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType } from '#lsg-client/contracts/entities.js'
import { PlaylistMapper } from '#lsg-client/mappers/legacy/playlist/playlistMapper.js'
import type { Snapshot } from '#lsg-client/mappers/legacy/snapshot.js'
import { TopicMapper } from '#lsg-client/mappers/legacy/topicMapper.js'

/** The active playlist with everything in it, mapped level by level. */
export class ResolvedPlaylistTopic extends TopicMapper<'resolvedPlaylist'> {
	private readonly playlists = new PlaylistMapper()
	/** The id of the playlist in the latest message. */
	public playlistId: string | undefined

	constructor() {
		super('resolvedPlaylist', [
			EntityType.PLAYLIST,
			EntityType.RUNDOWN,
			EntityType.SEGMENT,
			EntityType.PART,
			EntityType.PIECE,
			EntityType.SOURCE_LAYER,
			EntityType.OUTPUT_LAYER,
			EntityType.T_TIMER,
		])
	}

	protected map(data: ResolvedPlaylistEvent, snapshot: Snapshot): void {
		this.playlistId = data.id
		this.playlists.mapAll([data], {}, snapshot)
	}
}
