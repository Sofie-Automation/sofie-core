import { ResolvedPart, ResolvedPartState } from '@sofie-automation/live-status-gateway-api/dist'
import type { PartEntity } from '#lsg-client/contracts/entities.js'
import { Base } from './base.js'
import type { AdLib } from './adLib.js'
import type { Piece } from './piece.js'
import type { Playlist } from './playlist.js'
import type { Rundown } from './rundown.js'
import type { Segment } from './segment.js'
import { SofieClient } from '#lsg-client/client/index.js'
import { SofieActionError } from '#lsg-client/handlers/rest/sofieActionError.js'

export class Part extends Base<PartEntity> {
	public segmentId!: string
	public name!: string
	public autoNext?: boolean
	public instanceId!: string
	public externalId!: string
	public rank!: number
	public invalid!: boolean
	public floated!: boolean
	public untimed!: boolean
	public invalidReason?: ResolvedPart['invalidReason']
	public state?: ResolvedPartState
	public createdByAdLib!: boolean
	public publicData?: ResolvedPart['publicData']
	public timing!: PartEntity['timing']
	public additionalProperties?: ResolvedPart['additionalProperties']

	constructor(client: SofieClient, data: PartEntity) {
		super(client)
		this.id = data.id
		this._applyData(data)
		this.observeFields()
	}

	/** The segment this part belongs to, or undefined while it isn't known (yet). */
	get segment(): Segment | undefined {
		return this.client.segments.get(this.segmentId)
	}

	/** The rundown this part belongs to, or undefined while it isn't known (yet). */
	get rundown(): Rundown | undefined {
		return this.segment?.rundown
	}

	/** The playlist this part belongs to, or undefined while it isn't known (yet). */
	get playlist(): Playlist | undefined {
		return this.rundown?.playlist
	}

	/** The pieces in this part, ordered by where they start. */
	get pieces(): Piece[] {
		return this.client.pieces.childrenOf(this.id)
	}

	/** The rundown adLibs of this part. */
	get adLibs(): AdLib[] {
		return this.client.adLibs.childrenOf(this.id, this.client.parts)
	}

	get isLive(): boolean {
		return this.state === ResolvedPartState.CURRENT
	}

	/** Whether this part is the one that plays after the live part. */
	get isNext(): boolean {
		return this.state === ResolvedPartState.NEXT
	}

	/** Whether Sofie can play this part: it is neither invalid nor floated. */
	get isPlayable(): boolean {
		return !this.invalid && !this.floated
	}

	/**
	 * Makes this part the one that plays after the live part.
	 * Sofie refuses it while the playlist isn't active, during a hold, or when the part isn't playable.
	 */
	async setAsNext(): Promise<void> {
		const playlist = this.playlist
		if (!playlist) throw new SofieActionError(`Playlist unknown for Part ${this.id}`)
		return this.client.rest.playlists.setNextPart(playlist.id, this.id)
	}

	/** Takes this part on air: sets it as next unless it already is, then takes. See Playlist.take. */
	async take(): Promise<void> {
		const playlist = this.playlist
		if (!playlist) throw new SofieActionError(`Playlist unknown for Part ${this.id}`)
		if (!this.isNext) await this.setAsNext()
		return playlist.take()
	}

	// eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types
	async rename(newName: string) {
		const playlist = this.playlist
		const rundownId = this.rundown?.id
		if (!playlist || !rundownId) throw new Error(`Part ${this.id} is not under a cached rundown and playlist`)
		// The studio topic sets it, so it is missing until that topic has listed the playlist.
		const studioId = playlist.studioId
		if (!studioId) throw new Error(`Studio unknown for Playlist ${playlist.id}`)
		return this.client.rest.ingest.putPart({
			studioId,
			playlistId: playlist.id,
			rundownId,
			segmentId: this.segmentId,
			partId: this.id,
			part: {
				externalId: this.externalId,
				name: newName,
				rank: this.rank,
			},
		})
	}

	_patch(data: PartEntity): void {
		this._applyData(data)
		this.emit('update', this)
	}

	private _applyData(data: PartEntity): void {
		this.segmentId = data.segmentId
		this.name = data.name
		this.autoNext = data.autoNext
		this.instanceId = data.instanceId
		this.externalId = data.externalId
		this.rank = data.rank
		this.invalid = data.invalid
		this.floated = data.floated
		this.untimed = data.untimed
		this.invalidReason = data.invalidReason
		this.state = data.state
		this.createdByAdLib = data.createdByAdLib
		this.publicData = data.publicData
		this.timing = data.timing
		this.additionalProperties = data.additionalProperties
	}
}
