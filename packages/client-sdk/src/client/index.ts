import EventEmitter from 'eventemitter3'
import { compareShallow, reaction, untracked } from 'mobx'
import { LSGHandler } from '#client-sdk/handlers/lsgHandler.js'
import { RestHandler } from '#client-sdk/handlers/restHandler.js'
import { LiveStatusGatewayClient } from '#client-sdk/connection/lsgConnection.js'
import { LegacyLSGHandler } from '#client-sdk/handlers/legacyLsgHandler.js'
import { LegacyMapper } from '#client-sdk/mappers/legacy/legacyMapper.js'
import { JsonSource } from '#client-sdk/mappers/json/jsonSource.js'
import { StudioManager } from '#client-sdk/managers/studioManager.js'
import { BucketManager } from '#client-sdk/managers/bucketManager.js'
import { PlaylistManager } from '#client-sdk/managers/playlistManager.js'
import { RundownManager } from '#client-sdk/managers/rundownManager.js'
import { SegmentManager } from '#client-sdk/managers/segmentManager.js'
import { PartManager } from '#client-sdk/managers/partManager.js'
import { PieceManager } from '#client-sdk/managers/pieceManager.js'
import { SourceLayerManager } from '#client-sdk/managers/sourceLayerManager.js'
import { OutputLayerManager } from '#client-sdk/managers/outputLayerManager.js'
import { TTimerManager } from '#client-sdk/managers/tTimerManager.js'
import { AdLibManager } from '#client-sdk/managers/adLibManager.js'
import { PackageManager } from '#client-sdk/managers/packageManager.js'
import { NotificationManager } from '#client-sdk/managers/notificationManager.js'
import { AbSessionManager } from '#client-sdk/managers/abSessionManager.js'
import { SofieClientOptions } from '#client-sdk/handlers/types.js'
import type { ListenOptions, Unsubscribe } from '#client-sdk/contracts/eventSource.js'
import type { ClientEvents, ClientListenOptions, ClientUnlistenOptions } from '#client-sdk/client/events.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'
import type { StudioJSON } from '#client-sdk/structures/studio.js'
import type { PlaylistJSON } from '#client-sdk/structures/playlist.js'
import type { BucketJSON } from '#client-sdk/structures/bucket.js'
import type { NotificationJSON } from '#client-sdk/structures/notification.js'

/**
 * A snapshot: everything a client has loaded, as `client.toJSON()` and `JSON.stringify(client)` write it.
 * It holds the structures no other structure contains, each with everything inside it.
 * Every id in it refers to a structure in the same snapshot. See [Snapshots](https://sofie-automation.github.io/sofie-core/docs/next/client-sdk/snapshots).
 */
export interface ClientJSON {
	/** Every studio. */
	studios: StudioJSON[]
	/** Every playlist, with everything in it. */
	playlists: PlaylistJSON[]
	/** Every bucket, with its adLibs. */
	buckets: BucketJSON[]
	/** The notifications whose target isn't cached, so no structure contains them. */
	notifications: NotificationJSON[]
}

/** A listener added with a signal, kept to detach the abort handler again once the listener is removed. */
interface SignalledListener {
	event: string
	listener: unknown
	context: unknown
	once: boolean
	signal: AbortSignal
	onAbort: () => void
}

/**
 * The client for one Sofie system: its live state through the Live Status Gateway, and its actions through the REST API.
 * Read the state through the managers, like client.playlists, and follow it with on or watch.
 */
export class SofieClient extends EventEmitter<ClientEvents> {
	/** Every studio. */
	public readonly studios: StudioManager
	/** Every bucket of the studio's adLibs. */
	public readonly buckets: BucketManager
	/** Every playlist, with the active one as playlists.active. */
	public readonly playlists: PlaylistManager
	/** Every rundown of the active playlist. */
	public readonly rundowns: RundownManager
	/** Every segment of the active playlist. */
	public readonly segments: SegmentManager
	/** Every part of the active playlist. */
	public readonly parts: PartManager
	/** Every piece of the active playlist. */
	public readonly pieces: PieceManager
	/** The active playlist's source layers. */
	public readonly sourceLayers: SourceLayerManager
	/** The active playlist's output layers. */
	public readonly outputLayers: OutputLayerManager
	/** The active playlist's t-timers. */
	public readonly tTimers: TTimerManager
	/** The adLibs of the active playlist (rundown and global) and of the buckets. */
	public readonly adLibs: AdLibManager
	/** Every package the active playlist expects, with its status. */
	public readonly packages: PackageManager
	/** Every active notification. */
	public readonly notifications: NotificationManager
	/** The AB sessions of the pieces on air, with the players they got. */
	public readonly abSessions: AbSessionManager
	/** The REST API calls behind the structures' actions, by area. Prefer the actions, like playlist.take(). */
	public readonly rest: RestHandler
	/** The single connection to the Live Status Gateway, shared by the LSG handlers. */
	private readonly connection: LiveStatusGatewayClient
	/** Events derived by watching the client's state: each starts with its first listener and stops after its last. */
	private readonly watchedEvents = new Map<string, () => Unsubscribe>([
		['rundownChange', () => this.rundowns.watchChange()],
		['segmentChange', () => this.segments.watchChange()],
		['partTake', () => this.parts.watchTake()],
		['partNextChange', () => this.parts.watchNextChange()],
	])
	/** The watched events that have listeners, with how to stop watching each. */
	private readonly watching = new Map<string, Unsubscribe>()
	/** The listeners added with a signal whose abort handler is still attached. */
	private readonly signalled = new Set<SignalledListener>()
	/**
	 * Internal: while above zero, the managers emit no events. See _silently.
	 * A count, not a flag, so a silent change inside another one doesn't end the outer one's silence.
	 */
	public _silenced = 0
	/** Resets the baseline of every _watchSofieChanges, after a silent change. */
	private readonly rebaseWatchers = new Set<() => void>()

	/**
	 * Creates a client and connects it to Sofie.
	 * With no options, it connects to the REST API and the LSG on localhost.
	 */
	constructor(options: SofieClientOptions = {}) {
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
		// Only the first time: a reconnect isn't a new start.
		const stopReady = this.connection.on('synced', () => {
			stopReady()
			this.emit('clientReady', this)
		})
		const source = options.snapshot
			? new JsonSource(options.snapshot)
			: new LegacyMapper(new LegacyLSGHandler(this.connection))
		// Not stored: the listeners it registers keep it alive.
		new LSGHandler(this, source, options.track ?? 'all', options.untrackDelayMs ?? 5000)

		if (options.snapshot) {
			// The data is in already; after the constructor, so listeners added right after it hear it.
			queueMicrotask(() => this.emit('clientReady', this))
			return
		}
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

	// Every way to add or remove a listener goes through these overrides, so watched events start and stop with their listeners.
	// A once listener that fires is removed through removeListener.
	// removeListener keeps eventemitter3's positional arguments, because eventemitter3 calls it that way itself.

	override on<E extends keyof ClientEvents>(
		event: E,
		listener: EventEmitter.EventListener<ClientEvents, E>,
		options?: ClientListenOptions
	): this {
		return this.addWithOptions(event, listener, options, false)
	}

	/** Same as on. */
	override addListener<E extends keyof ClientEvents>(
		event: E,
		listener: EventEmitter.EventListener<ClientEvents, E>,
		options?: ClientListenOptions
	): this {
		return this.on(event, listener, options)
	}

	override once<E extends keyof ClientEvents>(
		event: E,
		listener: EventEmitter.EventListener<ClientEvents, E>,
		options?: ClientListenOptions
	): this {
		return this.addWithOptions(event, listener, options, true)
	}

	override removeListener<E extends keyof ClientEvents>(
		event: E,
		listener?: EventEmitter.EventListener<ClientEvents, E>,
		context?: unknown,
		once?: boolean
	): this {
		super.removeListener(event, listener, context, once)
		// Same matching as eventemitter3 uses, so exactly the removed listeners lose their abort handler.
		for (const entry of [...this.signalled]) {
			if (entry.event !== event) continue
			if (listener && entry.listener !== listener) continue
			if (once && !entry.once) continue
			if (context && entry.context !== context) continue
			this.detachSignal(entry)
		}
		this.stopWatchingIfUnheard(event)
		return this
	}

	/** Same as removeListener. */
	override off<E extends keyof ClientEvents>(
		event: E,
		listener?: EventEmitter.EventListener<ClientEvents, E>,
		options?: ClientUnlistenOptions
	): this {
		return this.removeListener(event, listener, options?.context)
	}

	override removeAllListeners(event?: keyof ClientEvents): this {
		super.removeAllListeners(event)
		for (const entry of [...this.signalled]) {
			if (event === undefined || entry.event === event) this.detachSignal(entry)
		}
		for (const watched of [...this.watching.keys()]) this.stopWatchingIfUnheard(watched)
		return this
	}

	private addWithOptions<E extends keyof ClientEvents>(
		event: E,
		listener: EventEmitter.EventListener<ClientEvents, E>,
		options: ClientListenOptions | undefined,
		once: boolean
	): this {
		const signal = options?.signal
		if (signal?.aborted) return this

		this.startWatching(event)
		const context = options?.context
		if (once) super.once(event, listener, context)
		else super.on(event, listener, context)

		if (signal) {
			const onAbort = () => this.removeListener(event, listener, context)
			signal.addEventListener('abort', onAbort, { once: true })
			this.signalled.add({ event, listener, context, once, signal, onAbort })
		}
		return this
	}

	private detachSignal(entry: SignalledListener): void {
		entry.signal.removeEventListener('abort', entry.onAbort)
		this.signalled.delete(entry)
	}

	/** Starts deriving a watched event, unless it already is. */
	private startWatching(event: string): void {
		const startWatching = this.watchedEvents.get(event)
		if (startWatching && !this.watching.has(event)) this.watching.set(event, startWatching())
	}

	/** Stops deriving a watched event once nothing listens to it. */
	private stopWatchingIfUnheard(event: string): void {
		if (this.listenerCount(event as keyof ClientEvents) > 0) return
		this.watching.get(event)?.()
		this.watching.delete(event)
	}

	/**
	 * Calls the listener whenever the selected value changes: the Node counterpart of useSofie.
	 * Only the fields the selector reads are watched, and values are compared one level deep, as in useSofie.
	 * The listener isn't called for the first value: read it from the selector yourself if you need it.
	 * It is called once per tick, after every change in that tick, so it never sees a state halfway through a change.
	 * With a signal, aborting it stops the watch as well.
	 */
	watch<T>(
		selector: (client: SofieClient) => T,
		listener: (value: T, previous: T) => void,
		options?: ListenOptions
	): Unsubscribe {
		return reaction(
			() => selector(this),
			(value, previous) => listener(value, previous),
			// Runs once all events of the current tick are in, so a take is one change, never "nothing live" in between.
			{ equals: compareShallow, scheduler: (run) => queueMicrotask(run), signal: options?.signal }
		)
	}

	/**
	 * Internal: runs a cache change without emitting events, because it comes from tracking, not from a change in Sofie.
	 * Hooks still run, so the state they keep (like t-timer zero timeouts) stays right.
	 * Covers every manager of this client, so one change can cascade through the levels.
	 */
	_silently(change: () => void): void {
		this._silenced++
		try {
			change()
		} finally {
			this._silenced--
		}
		if (this._silenced === 0) for (const rebase of this.rebaseWatchers) rebase()
	}

	/**
	 * Internal: like watch, but only for changes in Sofie, for the events derived from watching.
	 * A silent change moves the baseline instead, so filling the cache never looks like a take.
	 */
	_watchSofieChanges<T>(
		selector: (client: SofieClient) => T,
		listener: (value: T, previous: T) => void
	): Unsubscribe {
		let baseline = untracked(() => selector(this))
		const rebase = () => {
			baseline = untracked(() => selector(this))
		}
		this.rebaseWatchers.add(rebase)

		const unwatch = this.watch(selector, (value) => {
			if (compareShallow(value, baseline)) return
			const previous = baseline
			baseline = value
			listener(value, previous)
		})
		return () => {
			unwatch()
			this.rebaseWatchers.delete(rebase)
		}
	}

	/** Takes the next part on air in the active playlist. See Playlist.take. */
	async take(): Promise<void> {
		const playlist = this.playlists.active
		if (!playlist) throw new SofieActionError('No playlist is active')
		return playlist.take()
	}

	/** Everything cached, for JSON.stringify. Structures point to what they don't contain by id, which resolves within it. */
	toJSON(): ClientJSON {
		return {
			studios: this.studios.all().map((studio) => studio.toJSON()),
			playlists: this.playlists.all().map((playlist) => playlist.toJSON()),
			buckets: this.buckets.all().map((bucket) => bucket.toJSON()),
			notifications: this.notifications
				.all()
				.filter((notification) => !notification.target)
				.map((notification) => notification.toJSON()),
		}
	}

	/** Disconnects from the Live Status Gateway and stops reconnecting, until connect() is called again. */
	disconnect(): void {
		this.connection.disconnect()
	}
}
