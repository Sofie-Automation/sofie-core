import { PackageStatus } from '@sofie-automation/live-status-gateway-api/dist'
import type { PackageEntity } from '#client-sdk/contracts/entities.js'
import { Base } from './base.js'
import type { AdLib } from './adLib.js'
import type { Part } from './part.js'
import type { Piece } from './piece.js'
import type { Playlist } from './playlist.js'
import type { Rundown } from './rundown.js'
import type { Segment } from './segment.js'
import { SofieClient } from '#client-sdk/client/index.js'

/** The status of a media package a piece or adLib uses. */
export class Package extends Base<PackageEntity> {
	public playlistId!: string
	public packageName?: string
	public status!: PackageStatus
	public rundownId!: string
	public segmentId?: string
	public partId?: string
	public pieceOrAdLibId!: string
	public thumbnailUrl?: string
	public previewUrl?: string

	constructor(client: SofieClient, data: PackageEntity) {
		super(client)
		this.id = data.id
		this._applyData(data)
		this.observeFields()
	}

	/** The playlist this package belongs to, or undefined while it isn't known (yet). */
	get playlist(): Playlist | undefined {
		return this.client.playlists.get(this.playlistId)
	}

	/** The rundown of the piece or adLib, or undefined while it isn't known (yet). */
	get rundown(): Rundown | undefined {
		return this.client.rundowns.get(this.rundownId)
	}

	/** The segment of the piece or adLib, or undefined if it has none (or it isn't known yet). */
	get segment(): Segment | undefined {
		return this.segmentId ? this.client.segments.get(this.segmentId) : undefined
	}

	/** The part of the piece or adLib, or undefined if it has none (or it isn't known yet). */
	get part(): Part | undefined {
		return this.partId ? this.client.parts.get(this.partId) : undefined
	}

	/** The piece or adLib that uses this package, or undefined while it isn't known (yet). */
	get pieceOrAdLib(): Piece | AdLib | undefined {
		return this.client.pieces.get(this.pieceOrAdLibId) ?? this.client.adLibs.get(this.pieceOrAdLibId)
	}

	_patch(data: PackageEntity): void {
		this._applyData(data)
		this.emit('update', this)
	}

	private _applyData(data: PackageEntity): void {
		this.playlistId = data.playlistId
		this.packageName = data.packageName
		this.status = data.status
		this.rundownId = data.rundownId
		this.segmentId = data.segmentId
		this.partId = data.partId
		this.pieceOrAdLibId = data.pieceOrAdLibId
		this.thumbnailUrl = data.thumbnailUrl
		this.previewUrl = data.previewUrl
	}
}
