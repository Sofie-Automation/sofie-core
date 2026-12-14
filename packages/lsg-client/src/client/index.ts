import EventEmitter from 'eventemitter3'
import { compareShallow, reaction } from 'mobx'
import { LSGHandler, isLSGEvent, LSGEvents } from '#lsg-client/handlers/lsgHandler.js'
import { RestHandler } from '#lsg-client/handlers/restHandler.js'
import { LiveStatusGatewayClient } from '#lsg-client/connection/lsgConnection.js'
import { LegacyLSGHandler } from '#lsg-client/handlers/legacyLsgHandler.js'
import { LegacyMapper } from '#lsg-client/mappers/legacy/legacyMapper.js'
import { StudioManager } from '#lsg-client/managers/studioManager.js'
import { BucketManager } from '#lsg-client/managers/bucketManager.js'
import { PlaylistManager } from '#lsg-client/managers/playlistManager.js'
import { RundownManager } from '#lsg-client/managers/rundownManager.js'
import { SegmentManager } from '#lsg-client/managers/segmentManager.js'
import { PartManager } from '#lsg-client/managers/partManager.js'
import { PieceManager } from '#lsg-client/managers/pieceManager.js'
import { SourceLayerManager } from '#lsg-client/managers/sourceLayerManager.js'
import { OutputLayerManager } from '#lsg-client/managers/outputLayerManager.js'
import { TTimerManager } from '#lsg-client/managers/tTimerManager.js'
import { AdLibManager } from '#lsg-client/managers/adLibManager.js'
import { PackageManager } from '#lsg-client/managers/packageManager.js'
import { NotificationManager } from '#lsg-client/managers/notificationManager.js'
import { AbSessionManager } from '#lsg-client/managers/abSessionManager.js'
import { SofieClientOptions } from '#lsg-client/handlers/types.js'
import type { Unsubscribe } from '#lsg-client/contracts/eventSource.js'
import type { ClientEvents, LSGClientEvents } from '#lsg-client/client/events.js'

type SofieClientEvents = ClientEvents & LSGClientEvents

export class SofieClient extends EventEmitter<SofieClientEvents> {
	public readonly studios: StudioManager
	public readonly buckets: BucketManager
	public readonly playlists: PlaylistManager
	public readonly rundowns: RundownManager
	public readonly segments: SegmentManager
	public readonly parts: PartManager
	public readonly pieces: PieceManager
	public readonly sourceLayers: SourceLayerManager
	public readonly outputLayers: OutputLayerManager
	public readonly tTimers: TTimerManager
	public readonly adLibs: AdLibManager
	public readonly packages: PackageManager
	public readonly notifications: NotificationManager
	public readonly abSessions: AbSessionManager
	public readonly rest: RestHandler
	/** The single connection to the Live Status Gateway, shared by the LSG handlers. */
	private readonly connection: LiveStatusGatewayClient
	private ws: LSGHandler
	/** Events derived by watching the client's state: each starts with its first listener and stops after its last. */
	private readonly watchedEvents = new Map<string, () => Unsubscribe>([
		['rundownChange', () => this.rundowns.watchChange()],
		['segmentChange', () => this.segments.watchChange()],
		['partTake', () => this.parts.watchTake()],
		['partNextChange', () => this.parts.watchNextChange()],
	])
	/** The watched events that have listeners, with how to stop watching each. */
	private readonly watching = new Map<string, Unsubscribe>()

	constructor(options: SofieClientOptions) {
		super()
		this.rest = new RestHandler(options.restAPI)
		this.studios = new StudioManager(this)
		this.buckets = new BucketManager(this)
		this.playlists = new PlaylistManager(this)
		this.rundowns = new RundownManager(this)
		this.segments = new SegmentManager(this)
		this.parts = new PartManager(this)
		this.pieces = new PieceManager(this)
		this.sourceLayers = new SourceLayerManager(this)
		this.outputLayers = new OutputLayerManager(this)
		this.tTimers = new TTimerManager(this)
		this.adLibs = new AdLibManager(this)
		this.packages = new PackageManager(this)
		this.notifications = new NotificationManager(this)
		this.abSessions = new AbSessionManager(this)
		this.connection = new LiveStatusGatewayClient(options.lsgAPI)
		this.connection.on('connected', () => this.emit('connected'))
		this.connection.on('disconnected', () => this.emit('disconnected'))
		this.connection.on('debug', (message: string) => this.emit('debug', `[LSG] ${message}`))
		this.connection.on('warn', (message: string) => this.emit('warn', `[LSG] ${message}`))
		this.connection.on('error', (error) => this.emit('error', error))
		// Only the first connection: a reconnect isn't a new start.
		const stopReady = this.connection.on('connected', () => {
			stopReady()
			this.emit('clientReady', this)
		})
		const legacy = new LegacyLSGHandler(this, this.connection)
		this.ws = new LSGHandler(
			this,
			this.connection,
			new LegacyMapper(legacy),
			options.track ?? 'all',
			options.untrackDelayMs ?? 5000
		)

		// After the handlers, so their listeners are registered before the first message arrives.
		this.connect()
	}

	/**
	 * Connects to the Live Status Gateway. Called by the constructor.
	 * After a failed attempt the connection keeps retrying by itself, unless reconnectDelayMs is false.
	 */
	connect(): void {
		this.emit('debug', '[LSG] Connecting to the Live Status Gateway')
		this.connection
			.connect()
			.catch((e) => this.emit('error', e instanceof Error ? e : new Error(`Connection attempt failed: ${e}`)))
	}

	override on<E extends keyof SofieClientEvents>(
		event: E,
		listener: EventEmitter.EventListener<SofieClientEvents, E>
	): this {
		if (isLSGEvent(event)) {
			this.ws.ensureSubscribed(event)
		}
		const startWatching = this.watchedEvents.get(event)
		if (startWatching && !this.watching.has(event)) this.watching.set(event, startWatching())
		return super.on(event, listener)
	}

	override off<E extends keyof SofieClientEvents>(
		event: E,
		listener?: EventEmitter.EventListener<SofieClientEvents, E>
	): this {
		super.off(event, listener)
		if (isLSGEvent(event) && this.listenerCount(event) === 0) {
			this.ws.maybeUnsubscribe(event)
		}
		if (this.listenerCount(event) === 0) {
			this.watching.get(event)?.()
			this.watching.delete(event)
		}
		return this
	}

	/**
	 * Calls the listener whenever the selected value changes: the Node counterpart of useSofie.
	 * Only the fields the selector reads are watched, and values are compared one level deep, as in useSofie.
	 * The listener isn't called for the first value: read it from the selector yourself if you need it.
	 * It is called once per tick, after every change in that tick, so it never sees a state halfway through a change.
	 */
	watch<T>(selector: (client: SofieClient) => T, listener: (value: T, previous: T) => void): Unsubscribe {
		return reaction(
			() => selector(this),
			(value, previous) => listener(value, previous),
			// Runs once all events of the current tick are in, so a take is one change, never "nothing live" in between.
			{ equals: compareShallow, scheduler: (run) => queueMicrotask(run) }
		)
	}

	/** Disconnects from the Live Status Gateway and stops reconnecting, until connect() is called again. */
	disconnect(): void {
		this.connection.disconnect()
	}
}

export { LSGEvents }
