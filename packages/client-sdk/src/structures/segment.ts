import { ResolvedSegment } from '@sofie-automation/live-status-gateway-api/dist'
import type { SegmentEntity } from '#client-sdk/contracts/entities.js'
import { Base, type Serialized } from './base.js'
import { Timer } from './timing/timer.js'
import type { SegmentTiming } from './timing/segmentTiming.js'
import type { Part, PartJSON } from './part.js'
import type { Notification, NotificationJSON } from './notification.js'
import type { Playlist } from './playlist.js'
import type { Rundown } from './rundown.js'
import { SofieClient } from '#client-sdk/client/index.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'

/** The data fields of a segment. */
export interface SegmentData {
	/** Unique id of the segment. */
	id: string
	/** Id normally sourced from the ingest system */
	externalId: string
	/** User-facing identifier from the source system */
	identifier: string
	/** Name of the segment */
	name: string
	/** Rank for ordering */
	rank: number
	/** Whether the segment is hidden */
	isHidden: boolean
	/** Optional arbitrary data */
	publicData?: ResolvedSegment['publicData']
	/** The planned length of the segment, and timers for how it is going. */
	timing: SegmentTiming
	/** Fields the gateway sends beyond its schema. */
	additionalProperties?: ResolvedSegment['additionalProperties']
}

/** A segment in a snapshot, in its rundown's `segments`, with its parts and notifications. Its rundown is given by id. */
export interface SegmentJSON extends Serialized<SegmentData> {
	/** Id of the rundown this segment belongs to. */
	rundownId: string
	/** The parts of this segment. */
	parts: PartJSON[]
	/** The notifications about this segment. */
	notifications: NotificationJSON[]
}

/** A segment of a rundown, made of parts: usually one story of the show. */
export class Segment extends Base<SegmentEntity, SegmentJSON> implements SegmentData {
	/** The external id Sofie gives the AdLib testing segment. */
	private static readonly ADLIB_TESTING_EXTERNAL_ID = '__adlib-testing__'

	/**
	 * Id of the rundown this segment belongs to.
	 * @internal
	 */
	private rundownId!: string
	public externalId!: string
	public identifier!: string
	public name!: string
	public rank!: number
	public isHidden!: boolean
	public publicData?: ResolvedSegment['publicData']
	public timing!: SegmentTiming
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

	/** The notifications about this segment itself. See notificationsWithChildren for those about what is in it too. */
	get notifications(): Notification[] {
		return this.client.notifications.all().filter((notification) => notification.target === this)
	}

	/** The notifications about this segment, and about each of its parts and everything in them. */
	get notificationsWithChildren(): Notification[] {
		return [...this.notifications, ...this.parts.flatMap((part) => part.notificationsWithChildren)]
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

	protected override contained(): Record<string, Base[]> {
		return { parts: this.parts, notifications: this.notifications }
	}

	/** @internal */
	static entityOf(this: void, { parts: _parts, notifications: _notifications, ...json }: SegmentJSON): SegmentEntity {
		return json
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
