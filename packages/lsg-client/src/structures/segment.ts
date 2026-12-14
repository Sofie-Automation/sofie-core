import { ResolvedSegment } from '@sofie-automation/live-status-gateway-api/dist'
import type { SegmentEntity } from '#lsg-client/contracts/entities.js'
import { Base } from './base.js'
import type { Part } from './part.js'
import type { Playlist } from './playlist.js'
import type { Rundown } from './rundown.js'
import { SofieClient } from '#lsg-client/client/index.js'
import { SofieActionError } from '#lsg-client/handlers/rest/sofieActionError.js'

export class Segment extends Base<SegmentEntity> {
	/** The external id Sofie gives the AdLib testing segment. */
	private static readonly ADLIB_TESTING_EXTERNAL_ID = '__adlib-testing__'

	public rundownId!: string
	public externalId!: string
	public identifier!: string
	public name!: string
	public rank!: number
	public isHidden!: boolean
	public publicData?: ResolvedSegment['publicData']
	public timing!: SegmentEntity['timing']
	public additionalProperties?: ResolvedSegment['additionalProperties']

	constructor(client: SofieClient, data: SegmentEntity) {
		super(client)
		this.id = data.id
		this._applyData(data)
		this.observeFields()
	}

	/** The rundown this segment belongs to, or undefined while it isn't known (yet). */
	get rundown(): Rundown | undefined {
		return this.client.rundowns.get(this.rundownId)
	}

	/** The playlist this segment belongs to, or undefined while it isn't known (yet). */
	get playlist(): Playlist | undefined {
		return this.rundown?.playlist
	}

	/** The parts in this segment, sorted by rank. */
	get parts(): Part[] {
		return this.client.parts.childrenOf(this.id)
	}

	/** Whether the live part is in this segment. */
	get isLive(): boolean {
		return this.parts.some((part) => part.isLive)
	}

	/** Whether the next part is in this segment. */
	get isNext(): boolean {
		return this.parts.some((part) => part.isNext)
	}

	/** Whether this segment has a part Sofie can play. */
	get isPlayable(): boolean {
		return this.parts.some((part) => part.isPlayable)
	}

	/**
	 * Whether this is the segment Sofie adds to a rundown for AdLib testing.
	 * The LSG doesn't send that, so it's recognised by the fixed external id Sofie gives it.
	 */
	get isAdLibTesting(): boolean {
		return this.externalId === Segment.ADLIB_TESTING_EXTERNAL_ID
	}

	/** Makes the first playable part of this segment the next part. */
	async setAsNext(): Promise<void> {
		const playlist = this.playlist
		if (!playlist) throw new SofieActionError(`Playlist unknown for Segment ${this.id}`)
		return this.client.rest.playlists.setNextSegment(playlist.id, this.id)
	}

	/**
	 * Queues this segment: playback jumps to it once the live segment ends.
	 * If the next part is outside the live segment, this segment's first part becomes next right away instead.
	 */
	async queueAsNext(): Promise<void> {
		const playlist = this.playlist
		if (!playlist) throw new SofieActionError(`Playlist unknown for Segment ${this.id}`)
		return this.client.rest.playlists.queueNextSegment(playlist.id, this.id)
	}

	/** Takes the first playable part of this segment on air: sets the segment as next, then takes. See Playlist.take. */
	async take(): Promise<void> {
		const playlist = this.playlist
		if (!playlist) throw new SofieActionError(`Playlist unknown for Segment ${this.id}`)
		await this.setAsNext()
		return playlist.take()
	}

	_patch(data: SegmentEntity): void {
		this._applyData(data)
		this.emit('update', this)
	}

	private _applyData(data: SegmentEntity): void {
		this.rundownId = data.rundownId
		this.externalId = data.externalId
		this.identifier = data.identifier
		this.name = data.name
		this.rank = data.rank
		this.isHidden = data.isHidden
		this.publicData = data.publicData
		this.timing = data.timing
		this.additionalProperties = data.additionalProperties
	}
}
