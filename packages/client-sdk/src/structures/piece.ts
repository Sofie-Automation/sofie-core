import { ResolvedPiece } from '@sofie-automation/live-status-gateway-api/dist'
import type { PieceEntity } from '#client-sdk/contracts/entities.js'
import { Base, type Serialized } from './base.js'
import type { AbSession } from './abSession.js'
import type { OutputLayer } from './outputLayer.js'
import type { Package } from './package.js'
import type { Notification, NotificationJSON } from './notification.js'
import type { PieceTiming } from './timing/pieceTiming.js'
import { Timer } from './timing/timer.js'
import type { Part } from './part.js'
import type { Playlist } from './playlist.js'
import type { Rundown } from './rundown.js'
import type { Segment } from './segment.js'
import type { SourceLayer } from './sourceLayer.js'
import { SofieClient } from '#client-sdk/client/index.js'

/** The data fields of a piece. */
export interface PieceData {
	/** Unique id of the piece in this part: the part id and the piece id. A piece that spans parts, such as an infinite, is a separate piece in each of them. */
	id: string
	/** Id of the piece in Sofie, the same in every part it spans. */
	pieceId: string
	/** Unique id of the piece instance */
	instanceId?: string
	/** Id normally sourced from the ingest system */
	externalId: string
	/** User-facing name of the piece */
	name: string
	/** Priority of the piece */
	priority: number
	/** Whether this piece was created by an adlib */
	createdByAdLib: boolean
	/** Whether this piece is invalid and should be ignored */
	invalid: boolean
	/** Optional arbitrary data */
	publicData?: ResolvedPiece['publicData']
	/** Where the piece sits in its part. */
	timing: PieceTiming
	/** Optional tags attached to this piece */
	tags?: string[]
	/** Optional AB playback session assignments for this piece */
	abSessions?: ResolvedPiece['abSessions']
	/** Whether the piece is on air. */
	isActive: boolean
}

/** A piece in a snapshot, in its part's `pieces`, with its notifications. Its part, source layer and output layer are given by id. */
export interface PieceJSON extends Serialized<PieceData> {
	/** Id of the part this piece belongs to. */
	partId: string
	/** Id of the source layer for this piece */
	sourceLayerId: string
	/** Id of the output layer for this piece */
	outputLayerId: string
	/** The notifications about this piece. */
	notifications: NotificationJSON[]
}

/** A piece of a part: one item that plays while the part is on air, like a camera, a clip or a graphic. */
export class Piece extends Base<PieceEntity, PieceJSON> implements PieceData {
	/**
	 * Id of the part this piece belongs to.
	 * @internal
	 */
	private partId!: string
	public pieceId!: string
	public instanceId?: string
	public externalId!: string
	public name!: string
	public priority!: number
	/**
	 * Id of the source layer for this piece
	 * @internal
	 */
	private sourceLayerId!: string
	/**
	 * Id of the output layer for this piece
	 * @internal
	 */
	private outputLayerId!: string
	public createdByAdLib!: boolean
	public invalid!: boolean
	public publicData?: ResolvedPiece['publicData']
	public timing!: PieceTiming
	public tags?: string[]
	public abSessions?: ResolvedPiece['abSessions']
	public isActive!: boolean

	constructor(client: SofieClient, data: PieceEntity) {
		super(client)
		this.id = data.id
		this._applyData(data)
		this.observeFields()
	}

	/** The part this piece belongs to, or undefined while it isn't known (yet). */
	get part(): Part | undefined {
		return this.client.parts.get(this.partId)
	}

	/** The segment this piece belongs to, or undefined while it isn't known (yet). */
	get segment(): Segment | undefined {
		return this.part?.segment
	}

	/** The rundown this piece belongs to, or undefined while it isn't known (yet). */
	get rundown(): Rundown | undefined {
		return this.part?.rundown
	}

	/** The playlist this piece belongs to, or undefined while it isn't known (yet). */
	get playlist(): Playlist | undefined {
		return this.part?.playlist
	}

	/** The status of the media packages this piece uses. */
	get packages(): Package[] {
		return this.client.packages.all().filter((pkg) => pkg.pieceOrAdLib === this)
	}

	/** The notifications about this piece. */
	get notifications(): Notification[] {
		return this.client.notifications.all().filter((notification) => notification.isAbout(this))
	}

	/** The source layer this piece plays on, or undefined while it isn't known (yet). */
	get sourceLayer(): SourceLayer | undefined {
		return this.client.sourceLayers.get(this.sourceLayerId)
	}

	/**
	 * The AB playback sessions this piece uses, with the players they got.
	 * Empty while the piece isn't on air: only sessions of pieces on air are known for now.
	 * abSessions keeps the raw assignments, which planned pieces can carry too.
	 */
	get sessions(): AbSession[] {
		if (!this.isActive) return []
		return (this.abSessions ?? []).flatMap((session) => {
			const found = this.client.abSessions.get(`${session.poolName}:${session.sessionName}`)
			return found ? [found] : []
		})
	}

	/** The output layer this piece plays out through, or undefined while it isn't known (yet). */
	get outputLayer(): OutputLayer | undefined {
		return this.client.outputLayers.get(this.outputLayerId)
	}

	protected override contained(): Record<string, Base[]> {
		return { notifications: this.notifications }
	}

	/** @internal */
	static entityOf(this: void, { notifications: _notifications, ...json }: PieceJSON): PieceEntity {
		return json
	}

	protected _applyData(data: PieceEntity): void {
		this.partId = data.partId
		this.pieceId = data.pieceId
		this.instanceId = data.instanceId
		this.externalId = data.externalId
		this.name = data.name
		this.priority = data.priority
		this.sourceLayerId = data.sourceLayerId
		this.outputLayerId = data.outputLayerId
		this.createdByAdLib = data.createdByAdLib
		this.invalid = data.invalid
		this.publicData = data.publicData
		this.timing = {
			...data.timing,
			countdown: Timer.from(data.timing.countdown),
			played: Timer.from(data.timing.played),
			remaining: Timer.from(data.timing.remaining),
		}
		this.tags = data.tags
		this.abSessions = data.abSessions
		this.isActive = data.isActive ?? false
	}
}
