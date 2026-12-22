import { TTimerStatus } from '@sofie-automation/live-status-gateway-api/dist'
import type { TTimerEntity } from '#client-sdk/contracts/entities.js'
import { Base, type Serialized } from './base.js'
import { Timer } from './timing/timer.js'
import type { Part } from './part.js'
import type { Playlist } from './playlist.js'
import { SofieClient } from '#client-sdk/client/index.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'

/** The data fields of a t-timer. */
export interface TTimerData {
	/** Unique id of the t-timer. */
	id: string
	/** Timer index (1-3). The playlist always has 3 T-timer slots. */
	index: TTimerStatus['index']
	/** User-defined label for the timer */
	label: string
	/** Whether the timer has been configured (mode and state are not null) */
	configured: boolean
	/** Timer configuration/mode defining the timer's behavior. Null if not configured. */
	mode: TTimerStatus['mode']
	/**
	 * The running timer. Null if not configured.
	 * Core doesn't set `pauseTime` or `resumesAt` on t-timers yet, apart from the `pauseTime` of `projected`.
	 */
	state: Timer | null
	/** When the t-timer is expected to reach its anchor part, for the over/under. Running means progressing towards the anchor, paused means pushing it later. */
	projected: Timer | null
}

/** A t-timer in a snapshot, in its playlist's `tTimers`. Its playlist and its anchor part are given by id. */
export interface TTimerJSON extends Serialized<TTimerData> {
	/** Id of the playlist this timer belongs to. */
	playlistId: string
	/** The ID of the target Part that this timer is counting towards (the "timing anchor"). Optional - null if no anchor is set. */
	anchorPartId?: string | null
}

/** One of the three t-timers of a playlist: a clock the show is run by, counting up or down. */
export class TTimer extends Base<TTimerEntity, TTimerJSON> implements TTimerData {
	/**
	 * Id of the playlist this timer belongs to.
	 * @internal
	 */
	private playlistId!: string
	public index!: TTimerStatus['index']
	public label!: string
	public configured!: boolean
	public mode!: TTimerStatus['mode']
	public state!: Timer | null
	public projected!: Timer | null
	/**
	 * The ID of the target Part that this timer is counting towards (the "timing anchor"). Optional - null if no anchor is set.
	 * @internal
	 */
	private anchorPartId?: string | null

	constructor(client: SofieClient, data: TTimerEntity) {
		super(client)
		this.id = data.id
		this._applyData(data)
		this.observeFields()
	}

	/** The playlist this t-timer belongs to, or undefined while it isn't known (yet). */
	get playlist(): Playlist | undefined {
		return this.client.playlists.get(this.playlistId)
	}

	/** The part this t-timer is anchored to, or undefined if it has none (or it isn't known yet). */
	get anchorPart(): Part | undefined {
		return this.anchorPartId ? this.client.parts.get(this.anchorPartId) : undefined
	}

	/** Whether the t-timer is progressing with real time. */
	get isRunning(): boolean {
		return this.state?.isRunning ?? false
	}

	/** Whether the t-timer is frozen at a duration. Neither running nor paused means stopped. */
	get isPaused(): boolean {
		return this.state ? !this.state.isRunning : false
	}

	/** Starts counting down from durationMs. */
	async countdown(durationMs: number, options?: { stopAtZero?: boolean; startPaused?: boolean }): Promise<void> {
		return this.client.rest.tTimers.countdown(
			this.requirePlaylist().id,
			this.index,
			durationMs,
			options?.stopAtZero,
			options?.startPaused
		)
	}

	/** Starts counting up from zero. */
	async freeRun(options?: { startPaused?: boolean }): Promise<void> {
		return this.client.rest.tTimers.freeRun(this.requirePlaylist().id, this.index, options?.startPaused)
	}

	/** Pauses the timer. */
	async pause(): Promise<void> {
		return this.client.rest.tTimers.pause(this.requirePlaylist().id, this.index)
	}

	/** Resumes the timer after a pause. */
	async resume(): Promise<void> {
		return this.client.rest.tTimers.resume(this.requirePlaylist().id, this.index)
	}

	/**
	 * Starts the t-timer over in its current mode, staying paused or running.
	 * A countdown goes back to its full duration, a free run to zero, a time of day to its next target.
	 */
	async restart(): Promise<void> {
		return this.client.rest.tTimers.restart(this.requirePlaylist().id, this.index)
	}

	/**
	 * Sets the projection: when the t-timer is expected to reach its target, as a unix time in milliseconds.
	 * A paused projection doesn't move as time passes.
	 */
	async setProjectedTime(time: number, options?: { paused?: boolean }): Promise<void> {
		return this.client.rest.tTimers.setProjectedTime(this.requirePlaylist().id, this.index, time, options?.paused)
	}

	/**
	 * Sets the projection as a duration from now.
	 * A paused projection doesn't move as time passes.
	 */
	async setProjectedDuration(durationMs: number, options?: { paused?: boolean }): Promise<void> {
		return this.client.rest.tTimers.setProjectedDuration(
			this.requirePlaylist().id,
			this.index,
			durationMs,
			options?.paused
		)
	}

	/** Anchors the t-timer to a part, so Sofie calculates the projection from it. */
	async setAnchorPart(part: Part): Promise<void> {
		return this.client.rest.tTimers.setAnchorPart(this.requirePlaylist().id, this.index, part.id)
	}

	/** Clears the timer's projected time. */
	async clearProjection(): Promise<void> {
		return this.client.rest.tTimers.clearProjection(this.requirePlaylist().id, this.index)
	}

	private requirePlaylist(): Playlist {
		const playlist = this.playlist
		if (!playlist) throw new SofieActionError(`Playlist unknown for TTimer ${this.id}`)
		return playlist
	}

	/** @internal */
	static entityOf(this: void, json: TTimerJSON): TTimerEntity {
		return json
	}

	protected _applyData(data: TTimerEntity): void {
		this.playlistId = data.playlistId
		this.index = data.index
		this.label = data.label
		this.configured = data.configured
		this.mode = data.mode
		this.state = Timer.from(data.state)
		this.projected = Timer.from(data.projected)
		this.anchorPartId = data.anchorPartId
	}
}
