import { ResolvedPiece } from '@sofie-automation/live-status-gateway-api/dist'
import type { PieceEntity } from '#client-sdk/contracts/entities.js'
import { Base } from './base.js'
import type { AbSession } from './abSession.js'
import type { OutputLayer } from './outputLayer.js'
import type { Package } from './package.js'
import type { Notification } from './notification.js'
import type { PieceTiming } from './timing/pieceTiming.js'
import { Timer } from './timing/timer.js'
import type { Part } from './part.js'
import type { Playlist } from './playlist.js'
import type { Rundown } from './rundown.js'
import type { Segment } from './segment.js'
import type { SourceLayer } from './sourceLayer.js'
import { SofieClient } from '#client-sdk/client/index.js'

/** A piece of a part: one item that plays while the part is on air, like a camera, a clip or a graphic. */
export class Piece extends Base<PieceEntity> {
	/**
	 * Id of the part this piece belongs to.
	 * @internal
	 */
	private partId!: string
	/** Unique id of the piece instance */
	public instanceId?: string
	/** Id normally sourced from the ingest system */
	public externalId!: string
	/** User-facing name of the piece */
	public name!: string
	/** Priority of the piece */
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
	/** Whether this piece was created by an adlib */
	public createdByAdLib!: boolean
	/** Whether this piece is invalid and should be ignored */
	public invalid!: boolean
	/** Optional arbitrary data */
	public publicData?: ResolvedPiece['publicData']
	/** Where the piece sits in its part. */
	public timing!: PieceTiming
	/** Optional tags attached to this piece */
	public tags?: string[]
	/** Optional AB playback session assignments for this piece */
	public abSessions?: ResolvedPiece['abSessions']
	/** Whether the piece is on air. */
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
		return this.client.notifications.all().filter((notification) => notification.target === this)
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

	protected _applyData(data: PieceEntity): void {
		this.partId = data.partId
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
