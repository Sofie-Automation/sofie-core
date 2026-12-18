import type { StudioEvent } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType } from '#client-sdk/contracts/entities.js'
import type { Snapshot } from '#client-sdk/mappers/legacy/snapshot.js'
import { TopicMapper } from '#client-sdk/mappers/legacy/topicMapper.js'

/** The studio and every playlist in it, active or not. */
export class StudioTopic extends TopicMapper<'studio'> {
	constructor() {
		super('studio', [EntityType.STUDIO, EntityType.PLAYLIST])
	}

	protected map({ event: _event, id, playlists, ...studio }: StudioEvent, snapshot: Snapshot): void {
		// No id: there is no studio (yet).
		if (id === null) return

		snapshot.add(EntityType.STUDIO, { ...studio, id }, {})
		for (const playlist of playlists) {
			snapshot.add(EntityType.PLAYLIST, { ...playlist, studioId: id }, {})
		}
	}
}
