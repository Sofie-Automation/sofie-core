import {
	ActivePlaylistQuickLoop,
	ActivePlaylistTimingMode,
	PlaylistActivationStatus,
} from '@sofie-automation/live-status-gateway-api/dist'
import type { PlaylistEntity } from '#client-sdk/contracts/entities.js'
import { Base } from './base.js'
import { Timer } from './timer.js'
import type { AbSession } from './abSession.js'
import type { AdLib } from './adLib.js'
import type { OutputLayer } from './outputLayer.js'
import type { Package } from './package.js'
import type { Part } from './part.js'
import type { Rundown } from './rundown.js'
import type { Segment } from './segment.js'
import type { SourceLayer } from './sourceLayer.js'
import type { Studio } from './studio.js'
import type { TTimer } from './tTimer.js'
import { SofieClient } from '#client-sdk/client/index.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'

/** The timing of a playlist: its plan, as Unix timestamps and durations in milliseconds, and timers for how the show is going. */
export interface PlaylistTiming {
	/** How the playlist is timed: forward from a start, back from an end, by its duration, or not at all. */
	mode: ActivePlaylistTimingMode
	/** When the playlist started playing. */
	startedPlayback?: number
	/** When the playlist is planned to start. Only known for the active playlist. */
	expectedStart?: number
	/** How long the playlist is planned to take. */
	expectedDurationMs?: number
	/** When the playlist is planned to end. */
	expectedEnd?: number
	/** The time left to play. Null for a playlist that isn't active, and until Sofie has timed it. */
	remainingDuration: Timer | null
	/** When the playlist is now expected to end: read its `zeroTime`. Unlike `expectedEnd`, it includes the time already played. Null like `remainingDuration`. */
	estimatedEnd: Timer | null
	/** Time in hand: positive when ahead of schedule. Null like `remainingDuration`, and when there is no schedule to compare with. */
	timeInHand: Timer | null
}

/** The data a Playlist carries, without its getters and actions. */
export type IPlaylist = PlaylistEntity

/** A playlist: the rundowns that are run as one show, and the actions that run it, like take. */
export class Playlist extends Base<PlaylistEntity> implements IPlaylist {
	/** Id normally sourced from the ingest system */
	externalId!: string
	/** Instance id of the current part, if any */
	currentPartInstanceId?: string | null
	/** Instance id of the next part, if any */
	nextPartInstanceId?: string | null
	/** Blueprint-defined playout state, used to expose arbitrary information about playout */
	playoutState?: any
	/** Optional arbitrary data */
	publicData?: any
	studioId?: string
	/** The plan of the playlist, as Unix timestamps (ms) and durations, and timers for how the show is going. */
	timing?: PlaylistTiming
	/** Information about the current quickLoop, if any */
	quickLoop?: ActivePlaylistQuickLoop | null | undefined
	/** Fields the gateway sends beyond its schema. */
	additionalProperties?: Record<string, any> | undefined
	/** The user defined playlist name */
	public name!: string
	/** Whether this playlist is currently active or in rehearsal */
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

	/** The rundowns in this playlist, sorted by rank. */
	get rundowns(): Rundown[] {
		return this.client.rundowns.childrenOf(this.id)
	}

	/** All segments in this playlist, in show order. */
	get segments(): Segment[] {
		return this.rundowns.flatMap((rundown) => rundown.segments)
	}

	/** All parts in this playlist, in show order. */
	get parts(): Part[] {
		return this.rundowns.flatMap((rundown) => rundown.parts)
	}

	/** The source layers of this playlist's show style, sorted by rank. */
	get sourceLayers(): SourceLayer[] {
		return this.client.sourceLayers.childrenOf(this.id)
	}

	/** The output layers of this playlist's show style. */
	get outputLayers(): OutputLayer[] {
		return this.client.outputLayers.childrenOf(this.id)
	}

	/** The global adLibs of this playlist: the ones not tied to a part. */
	get globalAdLibs(): AdLib[] {
		return this.client.adLibs.childrenOf(this.id, this.client.playlists)
	}

	/** The status of the media packages the pieces and adLibs of this playlist use. */
	get packages(): Package[] {
		return this.client.packages.childrenOf(this.id)
	}

	/** The t-timers of this playlist, sorted by index. */
	get tTimers(): TTimer[] {
		return this.client.tTimers.childrenOf(this.id)
	}

	/** The AB playback sessions of the pieces on air in this playlist, with the players they got. */
	get abSessions(): AbSession[] {
		return this.client.abSessions.childrenOf(this.id)
	}

	// TODO: currentPart and nextPart search every part of the playlist.
	// Once the rest of the LSG is implemented, this lookup won't be needed.

	/** The part on air, or undefined while nothing is (or it isn't known yet). */
	get currentPart(): Part | undefined {
		return this.parts.find((part) => part.isLive)
	}

	/** The part that plays after the current one, or undefined while none is set (or it isn't known yet). */
	get nextPart(): Part | undefined {
		return this.parts.find((part) => part.isNext)
	}

	/** The segment of the current part. */
	get currentSegment(): Segment | undefined {
		return this.currentPart?.segment
	}

	/** The segment of the next part. */
	get nextSegment(): Segment | undefined {
		return this.nextPart?.segment
	}

	/** The rundown of the current part. */
	get currentRundown(): Rundown | undefined {
		return this.currentPart?.rundown
	}

	/** The rundown of the next part. */
	get nextRundown(): Rundown | undefined {
		return this.nextPart?.rundown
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

	/**
	 * Starts AdLib testing: adds an AdLib testing segment to the rundown (the first one by default) and takes into it.
	 * Sofie refuses it unless the playlist is active with nothing on air, and the studio allows AdLib testing.
	 */
	async activateAdLibTesting(rundown: Rundown | undefined = this.rundowns[0]): Promise<void> {
		if (!rundown) throw new SofieActionError(`Playlist ${this.id} has no rundowns`)
		return this.client.rest.playlists.activateAdLibTesting(this.id, rundown.id)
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

	/** Stops whatever plays on these source layers. */
	async clearSourceLayers(sourceLayers: SourceLayer[]): Promise<void> {
		return this.client.rest.playlists.clearSourceLayers(
			this.id,
			sourceLayers.map((layer) => layer.id)
		)
	}

	protected _applyData(status: PlaylistEntity): void {
		this.id = status.id
		this.externalId = status.externalId
		this.currentPartInstanceId = status.currentPartInstanceId
		this.nextPartInstanceId = status.nextPartInstanceId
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
