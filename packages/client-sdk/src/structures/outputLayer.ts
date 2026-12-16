import type { OutputLayerEntity } from '#client-sdk/contracts/entities.js'
import { Base } from './base.js'
import type { Playlist } from './playlist.js'
import type { SourceLayer } from './sourceLayer.js'
import { SofieClient } from '#client-sdk/client/index.js'

export class OutputLayer extends Base<OutputLayerEntity> {
	public playlistId!: string
	public name!: string
	public isFlattened!: boolean
	public isPGM!: boolean
	public sourceLayerIds!: string[]

	constructor(client: SofieClient, data: OutputLayerEntity) {
		super(client)
		this.id = data.id
		this._applyData(data)
		this.observeFields()
	}

	/** The playlist this layer belongs to, or undefined while it isn't known (yet). */
	get playlist(): Playlist | undefined {
		return this.client.playlists.get(this.playlistId)
	}

	/** The source layers that play out through this layer, as far as they are known. */
	get sourceLayers(): SourceLayer[] {
		return this.sourceLayerIds
			.map((id) => this.client.sourceLayers.get(id))
			.filter((layer): layer is SourceLayer => layer !== undefined)
	}

	_patch(data: OutputLayerEntity): void {
		this._applyData(data)
		this.emit('update', this)
	}

	private _applyData(data: OutputLayerEntity): void {
		this.playlistId = data.playlistId
		this.name = data.name
		this.isFlattened = data.isFlattened
		this.isPGM = data.isPGM
		this.sourceLayerIds = data.sourceLayerIds
	}
}
