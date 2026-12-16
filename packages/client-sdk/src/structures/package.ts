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
	/** Id of the playlist this package belongs to. */
	public playlistId!: string
	/** Name of the package */
	public packageName?: string
	/**
	 * Status:
	 * * `unknown` - status not determined (yet)
	 * * `ok` - no faults, can be played
	 * * `source_broken` - the source is present, but should not be played due to a technical malfunction (file is broken, camera robotics failed, REMOTE input is just bars, etc.)
	 * * `source_has_issues` - technically it can be played, but some issues with it were detected
	 * * `source_missing` - the source (file, live input) is missing and cannot be played
	 * * `source_not_ready` - can't be played for a non-technical reason (e.g. a placeholder clip with no content)
	 * * `source_not_set` - missing a file path
	 * * `source_unknown_state` - reported, but unrecognized state
	 */
	public status!: PackageStatus
	/** Id of the Rundown that a Piece (or AdLib) expecting this package belongs to */
	public rundownId!: string
	/** Id of the Segment that a Piece (or AdLib) expecting this package belongs to */
	public segmentId?: string
	/** Id of the Part that a Piece (or AdLib) expecting this package belongs to. It could be an Id of a Part from the Active Playlist topic, or a Part not exposed otherwise by the LSG. */
	public partId?: string
	/** Id of the Piece or AdLib that expects this package. It could be an Id of a Piece from the Active Pieces and Active Playlist topics, or an Id of an AdLib from the AdLibs topic. It could also be an Id of a Piece not exposed otherwise by the LSG, but still relevant, e.g. to summarize the status of packages within a specific Part/Segment. */
	public pieceOrAdLibId!: string
	/** URL where the thumbnail can be accessed */
	public thumbnailUrl?: string
	/** URL where the preview can be accessed */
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

	protected _applyData(data: PackageEntity): void {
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
