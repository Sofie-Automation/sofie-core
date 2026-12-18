import { BaseManager } from './base.js'
import { AdLib, BucketAdLib, GlobalAdLib, RundownAdLib } from '#client-sdk/structures/adLib.js'
import { AdLibEntity, EntityType } from '#client-sdk/contracts/entities.js'
import { SofieClient } from '#client-sdk/client/index.js'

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

	// Sofie's ranks can tie or be missing, so the gateway's list order decides.
	protected override rankOf(adLib: AdLibEntity): number {
		return adLib.order
	}

	/** Each kind of adLib gets its own class. The kind never changes: a moved bucket adLib stays in a bucket. */
	protected override createStructure(data: AdLibEntity): AdLib {
		switch (data.parent.type) {
			case EntityType.PART:
				return new RundownAdLib(this.client, data)
			case EntityType.PLAYLIST:
				return new GlobalAdLib(this.client, data)
		}
		return new BucketAdLib(this.client, data)
	}
}
