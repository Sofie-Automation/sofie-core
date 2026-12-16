import type { SourceLayerEntity } from '#client-sdk/contracts/entities.js'
import { Base } from './base.js'
import type { Playlist } from './playlist.js'
import { SofieClient } from '#client-sdk/client/index.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'

export class SourceLayer extends Base<SourceLayerEntity> {
	public playlistId!: string
	public name!: string
	public abbreviation!: string
	public isHidden!: boolean
	public type!: number
	public rank!: number

	constructor(client: SofieClient, data: SourceLayerEntity) {
		super(client)
		this.id = data.id
		this._applyData(data)
		this.observeFields()
	}

	/** The playlist this layer belongs to, or undefined while it isn't known (yet). */
	get playlist(): Playlist | undefined {
		return this.client.playlists.get(this.playlistId)
	}

	/** Stops whatever plays on this layer. See Playlist.clearSourceLayers. */
	async clear(): Promise<void> {
		return this.requirePlaylist().clearSourceLayers([this])
	}

	/**
	 * Plays the last sticky piece of this layer again.
	 * Sofie refuses it while the playlist isn't active, the layer isn't sticky, or it has no sticky piece yet.
	 */
	async recallSticky(): Promise<void> {
		return this.client.rest.sourceLayers.recallSticky(this.requirePlaylist().id, this.id)
	}

	private requirePlaylist(): Playlist {
		const playlist = this.playlist
		if (!playlist) throw new SofieActionError(`Playlist unknown for SourceLayer ${this.id}`)
		return playlist
	}

	_patch(data: SourceLayerEntity): void {
		this._applyData(data)
		this.emit('update', this)
	}

	private _applyData(data: SourceLayerEntity): void {
		this.playlistId = data.playlistId
		this.name = data.name
		this.abbreviation = data.abbreviation
		this.isHidden = data.isHidden
		this.type = data.type
		this.rank = data.rank
	}
}
