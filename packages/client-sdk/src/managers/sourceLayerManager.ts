import { BaseManager } from './base.js'
import { SourceLayer } from '#client-sdk/structures/sourceLayer.js'
import type { SourceLayerEntity } from '#client-sdk/contracts/entities.js'
import { SofieClient } from '#client-sdk/client/index.js'

/** Holds the active playlist's source layers: read them with get and all. */
export class SourceLayerManager extends BaseManager<SourceLayer, SourceLayerEntity> {
	constructor(client: SofieClient) {
		super(client, SourceLayer)
		this.linkToParent(client.playlists, 'playlistId')
	}
}
