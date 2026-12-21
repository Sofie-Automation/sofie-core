import { ActivePlaylistQuickLoop, PlaylistActivationStatus } from '@sofie-automation/live-status-gateway-api/dist'
import type { PlaylistEntity } from '#client-sdk/contracts/entities.js'
import { Base, type Serialized } from './base.js'
import { Timer } from './timing/timer.js'
import type { PlaylistTiming } from './timing/playlistTiming.js'
import type { Studio } from './studio.js'
import { SofieClient } from '#client-sdk/client/index.js'

/** The data fields of a playlist. */
export interface PlaylistData {
	/** Unique id of the playlist. */
	id: string
	/** Id normally sourced from the ingest system */
	externalId: string
	/** Blueprint-defined playout state, used to expose arbitrary information about playout */
	playoutState?: any
	/** Optional arbitrary data */
	publicData?: any
	/** The plan of the playlist, as Unix timestamps (ms) and durations, and timers for how the show is going. */
	timing?: PlaylistTiming
	/** Information about the current quickLoop, if any */
	quickLoop?: ActivePlaylistQuickLoop | null | undefined
	/** Fields the gateway sends beyond its schema. */
	additionalProperties?: Record<string, any> | undefined
	/** The user defined playlist name */
	name: string
	/** Whether this playlist is currently active or in rehearsal */
	activationStatus: PlaylistActivationStatus
}

/**
 * A playlist in a snapshot, in `ClientJSON.playlists`.
 * Its studio and its current and next part are given by id.
 */
export interface PlaylistJSON extends Serialized<PlaylistData> {
	/** Instance id of the current part, if any */
	currentPartInstanceId?: string | null
	/** Instance id of the next part, if any */
	nextPartInstanceId?: string | null
	/** Id of the studio this playlist belongs to. */
	studioId?: string
}

/** A playlist: the rundowns that are run as one show, and the actions that run it, like take. */
export class Playlist extends Base<PlaylistEntity, PlaylistJSON> implements PlaylistData {
	public externalId!: string
	/**
	 * Instance id of the current part, if any
	 * @internal
	 */
	private currentPartInstanceId?: string | null
	public playoutState?: any
	public publicData?: any
	/**
	 * Id of the studio this playlist belongs to.
	 * @internal
	 */
	private studioId?: string
	public timing?: PlaylistTiming
	public quickLoop?: ActivePlaylistQuickLoop | null | undefined
	public additionalProperties?: Record<string, any> | undefined
	public name!: string
	public activationStatus!: PlaylistActivationStatus

	constructor(client: SofieClient, status: PlaylistEntity) {
		super(client)
		this._applyData(status)
		this.observeFields()
	}

	/** The studio this playlist belongs to, or undefined while it isn't known (yet). */
	get studio(): Studio | undefined {
		return this.studioId ? this.client.studios.get(this.studioId) : undefined
	}

	/** Whether the playlist is active, on air or in rehearsal. */
	get isActive(): boolean {
		return this.activationStatus !== PlaylistActivationStatus.DEACTIVATED
	}

	/** Whether the playlist is active in rehearsal. */
	get isRehearsal(): boolean {
		return this.activationStatus === PlaylistActivationStatus.REHEARSAL
	}

	/** Activates the playlist on air. Sofie refuses it while another playlist in the studio is active. */
	async activateOnAir(): Promise<void> {
		return this.client.rest.playlists.activate(this.id, false)
	}

	/** Activates the playlist in rehearsal. Sofie refuses it while another playlist in the studio is active. */
	async activateRehearsal(): Promise<void> {
		return this.client.rest.playlists.activate(this.id, true)
	}

	/** Deactivates the playlist, taking it off air or out of rehearsal. */
	async deactivate(): Promise<void> {
		return this.client.rest.playlists.deactivate(this.id)
	}

	/**
	 * Takes the next part on air.
	 * Only from the part this client sees on air: if another take happened first, Sofie refuses this one instead of taking twice.
	 */
	async take(): Promise<void> {
		return this.client.rest.playlists.take(this.id, this.currentPartInstanceId ?? undefined)
	}

	/**
	 * Moves the next part by delta parts: negative moves back.
	 * Nothing happens when that goes past the first or last part.
	 * Sofie refuses it while the playlist isn't active, or has neither a current nor a next part.
	 */
	async moveNextPart(delta: number): Promise<void> {
		return this.client.rest.playlists.moveNextPart(this.id, delta)
	}

	/**
	 * Moves the next part to the segment delta segments away: negative moves back.
	 * Nothing happens when that goes past the first or last segment.
	 * Stays within the QuickLoop, unless ignoreQuickLoop is set.
	 * Sofie refuses it while the playlist isn't active, or has neither a current nor a next part.
	 */
	async moveNextSegment(delta: number, options?: { ignoreQuickLoop?: boolean }): Promise<void> {
		return this.client.rest.playlists.moveNextSegment(this.id, delta, options?.ignoreQuickLoop)
	}

	/**
	 * Resets the playlist to its start, as if it never went on air.
	 * Sofie refuses it while the playlist is active, unless resetting on air is enabled in its settings.
	 */
	async reset(): Promise<void> {
		return this.client.rest.playlists.reset(this.id)
	}

	/** Reloads the playlist's rundowns from their ingest source. */
	async reload(): Promise<void> {
		return this.client.rest.playlists.reload(this.id)
	}

	/** @internal */
	static entityOf(this: void, json: PlaylistJSON): PlaylistEntity {
		return json
	}

	protected _applyData(status: PlaylistEntity): void {
		this.id = status.id
		this.externalId = status.externalId
		this.currentPartInstanceId = status.currentPartInstanceId
		this.playoutState = status.playoutState
		this.publicData = status.publicData
		this.studioId = status.studioId
		this.timing = status.timing && {
			...status.timing,
			remainingDuration: Timer.from(status.timing.remainingDuration),
			estimatedEnd: Timer.from(status.timing.estimatedEnd),
			timeInHand: Timer.from(status.timing.timeInHand),
		}
		this.quickLoop = status.quickLoop
		this.additionalProperties = status.additionalProperties
		this.name = status.name
		this.activationStatus = status.activationStatus
	}
}
