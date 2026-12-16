import { ResolvedPiece } from '@sofie-automation/live-status-gateway-api/dist'
import type { PieceEntity } from '#client-sdk/contracts/entities.js'
import { Base } from './base.js'
import type { AbSession } from './abSession.js'
import type { OutputLayer } from './outputLayer.js'
import type { Package } from './package.js'
import type { Part } from './part.js'
import type { Playlist } from './playlist.js'
import type { Rundown } from './rundown.js'
import type { Segment } from './segment.js'
import type { SourceLayer } from './sourceLayer.js'
import { SofieClient } from '#client-sdk/client/index.js'

export class Piece extends Base<PieceEntity> {
	public partId!: string
	public instanceId?: string
	public externalId!: string
	public name!: string
	public priority!: number
	public sourceLayerId!: string
	public outputLayerId!: string
	public createdByAdLib!: boolean
	public invalid!: boolean
	public publicData?: ResolvedPiece['publicData']
	public timing!: ResolvedPiece['timing']
	public tags?: string[]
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
		return this.client.packages.all().filter((pkg) => pkg.pieceOrAdLibId === this.id)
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

	_patch(data: PieceEntity): void {
		this._applyData(data)
		this.emit('update', this)
	}

	private _applyData(data: PieceEntity): void {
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
		this.timing = data.timing
		this.tags = data.tags
		this.abSessions = data.abSessions
		this.isActive = data.isActive ?? false
	}
}
