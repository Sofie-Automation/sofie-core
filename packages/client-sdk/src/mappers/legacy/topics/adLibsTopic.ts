import type { AdLibsEvent } from '@sofie-automation/live-status-gateway-api/dist'
import { AdLibParent, EntityType } from '#client-sdk/contracts/entities.js'
import type { Snapshot } from '#client-sdk/mappers/legacy/snapshot.js'
import { TopicMapper } from '#client-sdk/mappers/legacy/topicMapper.js'

/** The adLibs of the active playlist: the rundown ones and the global ones. */
export class AdLibsTopic extends TopicMapper<'adLibs'> {
	constructor() {
		super('adLibs', [EntityType.AD_LIB])
	}

	protected map({ rundownPlaylistId: playlistId, adLibs, globalAdLibs }: AdLibsEvent, snapshot: Snapshot): void {
		this.playlistId = playlistId
		// No playlist id: no playlist is active.
		if (playlistId === null) return

		// The gateway sends each list in Sofie's order: the index is the adLib's order.
		for (const [order, { segmentId: _segmentId, partId, ...adLib }] of adLibs.entries()) {
			const parent: AdLibParent = { type: EntityType.PART, id: partId }
			snapshot.add(EntityType.AD_LIB, { ...adLib, order, parent }, { parent })
		}
		for (const [order, adLib] of globalAdLibs.entries()) {
			const parent: AdLibParent = { type: EntityType.PLAYLIST, id: playlistId }
			snapshot.add(EntityType.AD_LIB, { ...adLib, order, parent }, { parent })
		}
	}
}
