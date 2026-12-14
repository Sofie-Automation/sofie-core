import { BaseManager } from './base.js'
import { AdLib } from '#lsg-client/structures/adLib.js'
import { AdLibEntity, EntityType } from '#lsg-client/contracts/entities.js'
import { SofieClient } from '#lsg-client/client/index.js'

/** Rundown, global and bucket adLibs: each is linked below its part, its playlist or its bucket. */
export class AdLibManager extends BaseManager<AdLib, AdLibEntity> {
	protected override readonly events = {
		create: 'adLibCreate',
		update: 'adLibUpdate',
		delete: 'adLibDelete',
	} as const

	constructor(client: SofieClient) {
		super(client, AdLib)
		this.linkToParents([client.parts, client.playlists, client.buckets], ({ parent }) => {
			switch (parent.type) {
				case EntityType.PART:
					return { manager: client.parts, id: parent.id }
				case EntityType.PLAYLIST:
					return { manager: client.playlists, id: parent.id }
			}
			return { manager: client.buckets, id: parent.id }
		})
	}

	/** AdLibs have no rank: they keep the order they arrived in. */
	protected override rankOf(): number {
		return 0
	}
}
