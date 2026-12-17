import { ResolvedPart, ResolvedPartState } from '@sofie-automation/live-status-gateway-api/dist'
import type { PartEntity } from '#client-sdk/contracts/entities.js'
import { Base } from './base.js'
import { Timer } from './timing/timer.js'
import type { PartTiming } from './timing/partTiming.js'
import type { AdLib } from './adLib.js'
import type { Notification } from './notification.js'
import type { Piece } from './piece.js'
import type { Playlist } from './playlist.js'
import type { Rundown } from './rundown.js'
import type { Segment } from './segment.js'
import { SofieClient } from '#client-sdk/client/index.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'

/** A part of a segment: what is taken on air, one after another, with its pieces. */
export class Part extends Base<PartEntity> {
	/**
	 * Id of the segment this part belongs to.
	 * @internal
	 */
	private segmentId!: string
	/** User-presentable name of the part */
	public name!: string
	/** If this part will progress to the next automatically */
	public autoNext?: boolean
	/** Unique id of the part instance */
	public instanceId!: string
	/** Id normally sourced from the ingest system */
	public externalId!: string
	/** Rank for ordering */
	public rank!: number
	/** Whether this part is invalid and should not be taken */
	public invalid!: boolean
	/** Whether this part is floated and cannot be taken/nexted */
	public floated!: boolean
	/** Whether this part is excluded from normal timing calculations */
	public untimed!: boolean
	/** Optional explanation for why the part is invalid */
	public invalidReason?: ResolvedPart['invalidReason']
	/** Set only for the current or next part */
	public state?: ResolvedPartState
	/** Whether this part was created by an adlib */
	public createdByAdLib!: boolean
	/** Optional arbitrary data */
	public publicData?: ResolvedPart['publicData']
	/** Where the part falls in the playout, its lengths, and timers for how it is going. */
	public timing!: PartTiming
	/** Fields the gateway sends beyond its schema. */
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

	/** Whether this part is on air. */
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

	/** The notifications about this part itself. See notificationsWithChildren for those about what is in it too. */
	get notifications(): Notification[] {
		return this.client.notifications.all().filter((notification) => notification.target === this)
	}

	/** The notifications about this part, and about each of its pieces. */
	get notificationsWithChildren(): Notification[] {
		return [...this.notifications, ...this.pieces.flatMap((piece) => piece.notifications)]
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

	protected override contained(): Record<string, Base[]> {
		return { pieces: this.pieces, adLibs: this.adLibs, notifications: this.notifications }
	}

	protected _applyData(data: PartEntity): void {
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
		const { remaining, freezeCountdown, ...timing } = data.timing
		const rundownTiming = data.rundownTiming
		this.timing = {
			...timing,
			expectedDurationMs: rundownTiming?.expectedDurationMs ?? 0,
			displayDurationMs: rundownTiming?.displayDurationMs ?? 0,
			isInQuickLoop: rundownTiming?.isInQuickLoop ?? false,
			countsTowardsTiming: rundownTiming?.countsTowardsTiming ?? false,
			countdown: Timer.from(rundownTiming?.countdown),
			played: Timer.from(rundownTiming?.played),
			duration: Timer.from(rundownTiming?.duration),
			liveDisplayDuration: Timer.from(rundownTiming?.liveDisplayDuration),
			remaining: Timer.from(remaining),
			freezeCountdown: Timer.from(freezeCountdown),
		}
		this.additionalProperties = data.additionalProperties
	}
}
