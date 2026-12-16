import { BaseManager } from './base.js'
import { OutputLayer } from '#client-sdk/structures/outputLayer.js'
import type { OutputLayerEntity } from '#client-sdk/contracts/entities.js'
import { SofieClient } from '#client-sdk/client/index.js'

export class OutputLayerManager extends BaseManager<OutputLayer, OutputLayerEntity> {
	constructor(client: SofieClient) {
		super(client, OutputLayer)
		this.linkToParent(client.playlists, 'playlistId')
	}

	/** Output layers have no rank: they keep the order they arrived in. */
	protected override rankOf(): number {
		return 0
	}
}
