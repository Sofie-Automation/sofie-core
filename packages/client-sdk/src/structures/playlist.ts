import { ActivePlaylistQuickLoop, PlaylistActivationStatus } from '@sofie-automation/live-status-gateway-api/dist'
import type { PlaylistEntity } from '#client-sdk/contracts/entities.js'
import { Base, type Serialized } from './base.js'
import { Timer } from './timing/timer.js'
import type { PlaylistTiming } from './timing/playlistTiming.js'
import type { AbSession, AbSessionJSON } from './abSession.js'
import type { AdLib, AdLibJSON } from './adLib.js'
import type { OutputLayer, OutputLayerJSON } from './outputLayer.js'
import type { Package, PackageJSON } from './package.js'
import type { Notification, NotificationJSON } from './notification.js'
import type { Part } from './part.js'
import type { Rundown, RundownJSON } from './rundown.js'
import type { Segment } from './segment.js'
import type { SourceLayer, SourceLayerJSON } from './sourceLayer.js'
import type { Studio } from './studio.js'
import type { TTimer, TTimerJSON } from './tTimer.js'
import { SofieClient } from '#client-sdk/client/index.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'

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
 * It contains its rundowns, layers, t-timers, global adLibs, AB sessions, packages and notifications.
 * Its studio and its current and next part are given by id.
 */
export interface PlaylistJSON extends Serialized<PlaylistData> {
	/** Instance id of the current part, if any */
	currentPartInstanceId?: string | null
	/** Instance id of the next part, if any */
	nextPartInstanceId?: string | null
	/** Id of the studio this playlist belongs to. */
	studioId?: string
	/** The rundowns of this playlist. */
	rundowns: RundownJSON[]
	/** The source layers of this playlist. */
	sourceLayers: SourceLayerJSON[]
	/** The output layers of this playlist. */
	outputLayers: OutputLayerJSON[]
	/** The t-timers of this playlist. */
	tTimers: TTimerJSON[]
	/** The global adLibs of this playlist. */
	globalAdLibs: AdLibJSON[]
	/** The AB sessions of this playlist. */
	abSessions: AbSessionJSON[]
	/** The packages of this playlist. */
	packages: PackageJSON[]
	/** The notifications about this playlist. */
	notifications: NotificationJSON[]
}

/** A playlist: the rundowns that are run as one show, and the actions that run it, like take. */
export class Playlist extends Base<PlaylistEntity, PlaylistJSON> implements PlaylistData {
	public externalId!: string
	/**
	 * Instance id of the current part, if any
	 * @internal
	 */
	private currentPartInstanceId?: string | null
	/**
	 * Instance id of the next part, if any
	 * @internal
	 */
	private nextPartInstanceId?: string | null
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

	/** The part on air, or undefined while nothing is (or it isn't known yet). */
	get currentPart(): Part | undefined {
		return this.currentPartInstanceId ? this.client.parts.getByInstanceId(this.currentPartInstanceId) : undefined
	}

	/** The part that plays after the current one, or undefined while none is set (or it isn't known yet). */
	get nextPart(): Part | undefined {
		return this.nextPartInstanceId ? this.client.parts.getByInstanceId(this.nextPartInstanceId) : undefined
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

	/** The notifications about this playlist itself. See notificationsWithChildren for those about what is in it too. */
	get notifications(): Notification[] {
		return this.client.notifications.all().filter((notification) => notification.target === this)
	}

	/** The notifications about this playlist, and about each of its rundowns and everything in them. */
	get notificationsWithChildren(): Notification[] {
		return [...this.notifications, ...this.rundowns.flatMap((rundown) => rundown.notificationsWithChildren)]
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

	protected override contained(): Record<string, Base[]> {
		return {
			rundowns: this.rundowns,
			sourceLayers: this.sourceLayers,
			outputLayers: this.outputLayers,
			tTimers: this.tTimers,
			globalAdLibs: this.globalAdLibs,
			abSessions: this.abSessions,
			packages: this.packages,
			notifications: this.notifications,
		}
	}

	/** @internal */
	static entityOf(
		this: void,
		{
			rundowns: _rundowns,
			sourceLayers: _sourceLayers,
			outputLayers: _outputLayers,
			tTimers: _tTimers,
			globalAdLibs: _globalAdLibs,
			abSessions: _abSessions,
			packages: _packages,
			notifications: _notifications,
			...json
		}: PlaylistJSON
	): PlaylistEntity {
		return json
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
