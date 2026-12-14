import { TTimerStatus } from '@sofie-automation/live-status-gateway-api/dist'
import type { TTimerEntity } from '#lsg-client/contracts/entities.js'
import { Base } from './base.js'
import type { Part } from './part.js'
import type { Playlist } from './playlist.js'
import { SofieClient } from '#lsg-client/client/index.js'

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
