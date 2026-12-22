import { PackageStatus } from '@sofie-automation/live-status-gateway-api/dist'
import type { PackageEntity } from '#client-sdk/contracts/entities.js'
import { Base, type Serialized } from './base.js'
import type { AdLib } from './adLib.js'
import type { Part } from './part.js'
import type { Piece } from './piece.js'
import type { Playlist } from './playlist.js'
import type { Rundown } from './rundown.js'
import type { Segment } from './segment.js'
import { SofieClient } from '#client-sdk/client/index.js'

/** The data fields of a package. */
export interface PackageData {
	/** Unique id of the package. */
	id: string
	/** Name of the package */
	packageName?: string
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
	status: PackageStatus
	/** URL where the thumbnail can be accessed */
	thumbnailUrl?: string
	/** URL where the preview can be accessed */
	previewUrl?: string
}

/**
 * A package status in a snapshot, in its playlist's `packages`.
 * The piece or adLib that uses the package, and its part, segment and rundown, are given by id.
 */
export interface PackageJSON extends Serialized<PackageData> {
	/** Id of the playlist this package belongs to. */
	playlistId: string
	/** Id of the rundown of the piece or adLib that uses this package. */
	rundownId: string
	/** Id of the segment of the piece or adLib that uses this package. */
	segmentId?: string
	/** Id of the part of the piece or adLib that uses this package. */
	partId?: string
	/** Id of the piece, piece instance or adLib that uses this package. */
	pieceOrAdLibId: string
}

/** The status of a media package a piece or adLib uses. */
export class Package extends Base<PackageEntity, PackageJSON> implements PackageData {
	/**
	 * Id of the playlist this package belongs to.
	 * @internal
	 */
	private playlistId!: string
	public packageName?: string
	public status!: PackageStatus
	/**
	 * Id of the rundown of the piece or adLib that uses this package.
	 * @internal
	 */
	private rundownId!: string
	/**
	 * Id of the segment of the piece or adLib that uses this package.
	 * @internal
	 */
	private segmentId?: string
	/**
	 * Id of the part of the piece or adLib that uses this package.
	 * @internal
	 */
	private partId?: string
	/**
	 * Id of the piece, piece instance or adLib that uses this package.
	 * @internal
	 */
	private pieceOrAdLibId!: string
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
		// Sofie gives a piece instance's status the instance id.
		return (
			this.client.pieces.getByPieceId(this.pieceOrAdLibId) ??
			this.client.pieces.getByInstanceId(this.pieceOrAdLibId) ??
			this.client.adLibs.get(this.pieceOrAdLibId)
		)
	}

	/** @internal */
	static entityOf(this: void, json: PackageJSON): PackageEntity {
		return json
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
