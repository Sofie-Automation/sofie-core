import { ResolvedSegment, SegmentCountdownType } from '@sofie-automation/live-status-gateway-api/dist'
import type { SegmentEntity } from '#client-sdk/contracts/entities.js'
import { Base } from './base.js'
import { Timer } from './timer.js'
import type { Part } from './part.js'
import type { Playlist } from './playlist.js'
import type { Rundown } from './rundown.js'
import { SofieClient } from '#client-sdk/client/index.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'

/** The timing of a segment: its planned length, and timers for how it is going. Durations in milliseconds. */
export interface SegmentTiming {
	/** The time the segment is meant to take, its budget. 0 when it has none. */
	budgetDurationMs: number
	/** The length of the content of the segment: the expected durations of its parts, without untimed, adlibbed and removed parts. Never the budget. Only known for the active playlist. */
	expectedDurationMs?: number
	/** What the countdown within the segment counts. Absent when unset, in which case Sofie counts the part's expected duration. */
	countdownType?: SegmentCountdownType
	/** How long the segment has played, without untimed parts. It counts up, so it reads negative. Null until Sofie has timed it. */
	playedOut: Timer | null
	/** The time left of the segment: its budget or the expected durations of its parts, minus what has played. Negative once overrun. Null until Sofie has timed it. */
	remaining: Timer | null
}

/** A segment of a rundown, made of parts: usually one story of the show. */
export class Segment extends Base<SegmentEntity> {
	/** The external id Sofie gives the AdLib testing segment. */
	private static readonly ADLIB_TESTING_EXTERNAL_ID = '__adlib-testing__'

	/** Id of the rundown this segment belongs to. */
	public rundownId!: string
	/** Id normally sourced from the ingest system */
	public externalId!: string
	/** User-facing identifier from the source system */
	public identifier!: string
	/** Name of the segment */
	public name!: string
	/** Rank for ordering */
	public rank!: number
	/** Whether the segment is hidden */
	public isHidden!: boolean
	/** Optional arbitrary data */
	public publicData?: ResolvedSegment['publicData']
	/** The planned length of the segment, and timers for how it is going. */
	public timing!: SegmentTiming
	/** Fields the gateway sends beyond its schema. */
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

	protected _applyData(data: SegmentEntity): void {
		this.rundownId = data.rundownId
		this.externalId = data.externalId
		this.identifier = data.identifier
		this.name = data.name
		this.rank = data.rank
		this.isHidden = data.isHidden
		this.publicData = data.publicData
		this.timing = {
			budgetDurationMs: data.timing.budgetDurationMs,
			expectedDurationMs: data.timing.expectedDurationMs,
			countdownType: data.timing.countdownType,
			playedOut: Timer.from(data.timing.playedOut),
			remaining: Timer.from(data.timing.remaining),
		}
		this.additionalProperties = data.additionalProperties
	}
}
