import { TTimerStatus } from '@sofie-automation/live-status-gateway-api/dist'
import type { TTimerEntity } from '#client-sdk/contracts/entities.js'
import { Base } from './base.js'
import type { Part } from './part.js'
import type { Playlist } from './playlist.js'
import { SofieClient } from '#client-sdk/client/index.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'

export class TTimer extends Base<TTimerEntity> {
	public playlistId!: string
	public index!: TTimerStatus['index']
	public label!: string
	public configured!: boolean
	public mode!: TTimerStatus['mode']
	public state!: TTimerStatus['state']
	public projected?: TTimerStatus['projected']
	public anchorPartId?: string | null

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
		return this.state?.paused === false
	}

	/** Whether the t-timer is frozen at a duration. Neither running nor paused means stopped. */
	get isPaused(): boolean {
		return this.state?.paused === true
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

	async pause(): Promise<void> {
		return this.client.rest.tTimers.pause(this.requirePlaylist().id, this.index)
	}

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

	async clearProjection(): Promise<void> {
		return this.client.rest.tTimers.clearProjection(this.requirePlaylist().id, this.index)
	}

	private requirePlaylist(): Playlist {
		const playlist = this.playlist
		if (!playlist) throw new SofieActionError(`Playlist unknown for TTimer ${this.id}`)
		return playlist
	}

	_patch(data: TTimerEntity): void {
		this._applyData(data)
		this.emit('update', this)
	}

	private _applyData(data: TTimerEntity): void {
		this.playlistId = data.playlistId
		this.index = data.index
		this.label = data.label
		this.configured = data.configured
		this.mode = data.mode
		this.state = data.state
		this.projected = data.projected
		this.anchorPartId = data.anchorPartId
	}
}
