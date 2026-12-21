import type { ResolvedPlaylistEvent } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType } from '#client-sdk/contracts/entities.js'
import { PlaylistMapper } from '#client-sdk/mappers/legacy/playlist/playlistMapper.js'
import type { Snapshot } from '#client-sdk/mappers/legacy/snapshot.js'
import { TopicMapper } from '#client-sdk/mappers/legacy/topicMapper.js'

/** The active playlist. */
export class ResolvedPlaylistTopic extends TopicMapper<'resolvedPlaylist'> {
	private readonly playlists = new PlaylistMapper()

	constructor() {
		super('resolvedPlaylist', [EntityType.PLAYLIST])
	}

	protected map(data: ResolvedPlaylistEvent, snapshot: Snapshot): void {
		this.playlistId = data.id
		this.playlists.mapAll([data], {}, snapshot)
	}
}
