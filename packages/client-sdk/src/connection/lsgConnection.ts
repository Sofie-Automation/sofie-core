import {
	ActivePiecesEvent,
	ActivePlaylistEvent,
	AdLibsEvent,
	AdLibStatus,
	BucketsEvent,
	GlobalAdLibStatus,
	HeartbeatEvent,
	NotificationsEvent,
	PackagesEvent,
	PingEvent,
	PongEvent,
	ResolvedPlaylistEvent,
	SegmentsEvent,
	Slash,
	StudioEvent,
	SubscriptionName,
	SubscriptionStatusError,
	SubscriptionStatusSuccess,
} from '@sofie-automation/live-status-gateway-api'
import type { LsgApiOptions, LsgWebSocket } from '#client-sdk/handlers/types.js'
import { EventSource } from '#client-sdk/contracts/eventSource.js'

const DEFAULT_URL = 'ws://localhost:8080'
const DEFAULT_RECONNECT_DELAY_MS = 3000
/** WebSocket.OPEN, as a value: an injected WebSocket class may not have the constant. */
const SOCKET_OPEN = 1

type TopicNamesProp = SubscriptionName | SubscriptionName[]
export type SubscribeEvent = {
	event: 'subscribe' | 'unsubscribe'
	subscription: {
		name: SubscriptionName
	}
	reqid?: number
}

export type LiveStatusEvent = (Slash & { reqid?: number }) | SubscribeEvent | PingEvent

export interface ILiveStatus {
	adLibs: AdLibsEvent
	pong: PongEvent
	heartbeat: HeartbeatEvent
	subscribe: SubscribeEvent
	subscriptionStatus: SubscriptionStatusError | SubscriptionStatusSuccess
	studio: StudioEvent
	activePlaylist: ActivePlaylistEvent
	resolvedPlaylist: ResolvedPlaylistEvent
	activePieces: ActivePiecesEvent
	segments: SegmentsEvent
	notifications: NotificationsEvent
	buckets: BucketsEvent
	packages: PackagesEvent
}
export type LiveStatusHandlers = {
	[K in keyof ILiveStatus]: [NonNullable<ILiveStatus[K]>]
}

/**
 * Lifecycle events of the socket itself, emitted next to the LSG messages.
 * `disconnected` is only emitted when an open connection is lost or closed, not when a connection attempt fails.
 */
export type ConnectionLifecycleHandlers = {
	connected: []
	/** After connecting: the state of every topic subscribed at that moment has arrived. */
	synced: []
	disconnected: []
	/** What the connection is doing, for logging. */
	debug: [message: string]
	/** Something unexpected that the connection recovered from. */
	warn: [message: string]
	error: [error: Error]
}

export type LiveStatusClientHandlers = LiveStatusHandlers & ConnectionLifecycleHandlers

export type AdLib = AdLibStatus | GlobalAdLibStatus

export enum LSG_META_EVENTS {
	PING = 'ping',
	PONG = 'pong',
	HEARTBEAT = 'heartbeat',
	SUBSCRIBE = 'subscribe',
	SUBSCRIPTION_STATUS = 'subscriptionStatus',
}

export enum CONNECTION_HEALTH {
	HEALTHY = 'healthy',
	WEAK = 'weak',
	BAD = 'bad',
	CONNECTING = 'connecting',
	DISCONNECTED = 'disconnected',
	IDLE = 'idle',
}

export const HEALTH_THRESHOLDS_IN_SECONDS = {
	HEALTHY: 0,
	WEAK: 1.5,
	BAD: 3,
	DISCONNECTED: -1,
} as const

/**
 * Whether a message with this event name can arrive from the Live Status Gateway.
 * `ping` is excluded because only the client sends it.
 */
export function isLiveStatusEventName(eventName: string): eventName is keyof LiveStatusHandlers {
	if (eventName === 'ping') return false
	return (
		Object.values<string>(LSG_META_EVENTS).includes(eventName) ||
		Object.values<string>(SubscriptionName).includes(eventName)
	)
}

export class LiveStatusGatewayClient extends EventSource<LiveStatusClientHandlers> {
	private readonly url: URL
	private readonly WebSocket: new (url: string) => LsgWebSocket
	private readonly reconnectDelayMs: number | false

	private connection: LsgWebSocket | undefined
	/** Cleared by disconnect(), so a manual disconnect is not undone by a reconnect. */
	private shouldReconnect = false
	private reconnectTimeout: ReturnType<typeof setTimeout> | undefined
	private connected: boolean = false
	private _lastHeartBeat: Date | undefined

	private activeSubscriptions = new Set<SubscriptionName>()

	private reqid: number
	/** The reqid of the ping sent after subscribing on open. Its pong marks the subscribed topics' state as arrived. */
	private syncReqid: number | undefined

	constructor(options: LsgApiOptions = {}) {
		super()

		this.url = new URL(options.url ?? DEFAULT_URL)
		// A WebSocket address is http(s) with another name.
		if (this.url.protocol === 'http:') this.url.protocol = 'ws:'
		else if (this.url.protocol === 'https:') this.url.protocol = 'wss:'
		this.WebSocket = options.WebSocket ?? WebSocket
		this.reconnectDelayMs = options.reconnectDelayMs ?? DEFAULT_RECONNECT_DELAY_MS

		this.reqid = 0
	}

	public get canConnect(): boolean {
		return (
			this.connectionHealth === CONNECTION_HEALTH.DISCONNECTED || this.connectionHealth === CONNECTION_HEALTH.IDLE
		)
	}

	public get isConnected(): boolean {
		return this.connected
	}

	/** The socket is open, so messages can be sent. */
	private get isSocketOpen(): boolean {
		return this.connection?.readyState === SOCKET_OPEN
	}

	public get connectionUrl(): string | undefined {
		return this.connection?.url
	}

	public get lastHeartBeat(): Date | undefined {
		return this._lastHeartBeat
	}

	public get heartBeatAge(): number {
		return this.lastHeartBeat ? (new Date().valueOf() - this.lastHeartBeat.valueOf()) / 1000 : -1
	}

	public get connectionHealth(): CONNECTION_HEALTH {
		if (!this.connection) return CONNECTION_HEALTH.IDLE
		if (!this.connected) return CONNECTION_HEALTH.DISCONNECTED

		const age = this.heartBeatAge

		switch (true) {
			case age === -1:
				return CONNECTION_HEALTH.CONNECTING

			case age >= HEALTH_THRESHOLDS_IN_SECONDS.BAD:
				return CONNECTION_HEALTH.BAD
			case age >= HEALTH_THRESHOLDS_IN_SECONDS.WEAK:
				return CONNECTION_HEALTH.WEAK
			case age >= HEALTH_THRESHOLDS_IN_SECONDS.HEALTHY:
				return CONNECTION_HEALTH.HEALTHY

			default:
				// unexpected and therefore not healthy
				return CONNECTION_HEALTH.BAD
		}
	}

	/**
	 * Opens the connection.
	 * The returned promise rejects if this attempt fails, but unless reconnectDelayMs is false,
	 * the connection keeps retrying until it is connected or disconnect() is called.
	 */
	public async connect(): Promise<void> {
		if (this.connected) return Promise.reject(new Error('Already Connected to the Live Status Gateway'))
		else if (this.connection) this.connection.close()

		this.shouldReconnect = true
		this.clearReconnectTimeout()

		const connection = new this.WebSocket(this.url.href)
		this.connection = connection

		// Events from a socket that has since been replaced (by connect() or disconnect()) must not touch the current state.
		const isCurrent = () => this.connection === connection

		return new Promise((resolve, reject) => {
			connection.addEventListener('open', () => {
				if (!isCurrent()) return
				this.handleOpen()
				resolve()
			})

			connection.addEventListener('close', () => {
				if (isCurrent()) {
					this.handleClose()
					this.scheduleReconnect()
				}
				// No-op if the connection was opened before.
				reject(new Error(`Failed to connect to Live Status Gateway`))
			})

			// A close event always follows an error event, so the cleanup happens there.
			connection.addEventListener('error', (error) => {
				if (!isCurrent()) return
				this.emit('error', new Error(`Socket error: ${error.type}`))
			})

			connection.addEventListener('message', (message) => {
				if (!isCurrent()) return
				try {
					// Server heartbeat is only sent if there is no subscription traffic within 1 second
					// because any message delays the heartbeat we treat messages as heartbeat too.
					this._lastHeartBeat = new Date()

					const data = JSON.parse(String(message.data))
					const eventName = data.event

					if (isLiveStatusEventName(eventName)) {
						if (eventName === 'heartbeat') this.handleHeartbeat()
						this.emit(eventName, data)
						if (eventName === 'pong' && data.reqid === this.syncReqid) {
							this.syncReqid = undefined
							this.emit('synced')
						}
					} else {
						this.emit('warn', `Received unknown event "${eventName}"`)
					}
				} catch (e) {
					this.emit('error', e instanceof Error ? e : new Error(`Failed to parse LSG message: ${e}`))
				}
			})
		})
	}

	private handleOpen() {
		this.emit('debug', 'Connected')
		this.connected = true
		this._lastHeartBeat = new Date()

		// RE-SUBSCRIBE to everything we were listening to before the drop
		for (const subscription of this.activeSubscriptions) {
			this.subscribe(subscription)
		}
		// The LSG answers in order, and sends a topic's state right after confirming its subscription.
		// So the pong to this ping comes after the state of every topic subscribed above.
		this.syncReqid = this.reqid++
		this.send({ event: 'ping', reqid: this.syncReqid })

		this.emit('connected')
	}

	/**
	 * Manually closes the connection to the Live Status Gateway.
	 * The connectionHealth will transition to IDLE.
	 * Note: Event listeners are preserved and will automatically
	 * re-subscribe if connect() is called again.
	 */
	public disconnect(): void {
		this.shouldReconnect = false
		this.clearReconnectTimeout()

		if (this.connection) {
			// 1. Close the socket
			this.connection.close()
			// 2. Perform immediate cleanup
			this.handleClose()
		}
	}

	private scheduleReconnect() {
		if (!this.shouldReconnect || this.reconnectDelayMs === false || this.reconnectTimeout) return

		this.emit('debug', `Reconnecting in ${this.reconnectDelayMs}ms`)
		this.reconnectTimeout = setTimeout(() => {
			this.reconnectTimeout = undefined
			// A failed attempt schedules the next one from its close event.
			this.connect().catch(() => undefined)
		}, this.reconnectDelayMs)
	}

	private clearReconnectTimeout() {
		if (!this.reconnectTimeout) return
		clearTimeout(this.reconnectTimeout)
		this.reconnectTimeout = undefined
	}

	private handleClose() {
		const wasConnected = this.connected
		this.connected = false
		this.connection = undefined
		this._lastHeartBeat = undefined

		if (wasConnected) {
			this.emit('debug', 'Disconnected')
			this.emit('disconnected')
		}
	}

	private handleHeartbeat() {
		this._lastHeartBeat = new Date()
	}

	// Useful for debugging
	// private _subscribeAll(omit?: TopicNamesProp) {
	// 	const omitArray: SubscriptionName[] = Array.isArray(omit) ? omit : omit ? [omit] : ([] as SubscriptionName[])

	// 	;(Object.keys(SubscriptionName) as SubscriptionName[]).forEach((eventType: SubscriptionName) => {
	// 		if (!omitArray.includes(eventType)) {
	// 			this.subscribe(eventType)
	// 		}
	// 	})
	// }

	private subscribe(eventName: TopicNamesProp, reqid?: number) {
		if (Array.isArray(eventName)) for (const e of eventName) this.subscribe(e)
		else {
			this.activeSubscriptions.add(eventName)

			if (this.isSocketOpen) {
				this.send({
					event: 'subscribe',
					subscription: { name: eventName },
					reqid,
				})
			}
		}
	}

	private unsubscribe(eventName: TopicNamesProp, reqid?: number) {
		if (Array.isArray(eventName)) for (const e of eventName) this.unsubscribe(e)
		else {
			this.activeSubscriptions.delete(eventName)

			if (this.isSocketOpen) {
				this.send({
					event: 'unsubscribe',
					subscription: { name: eventName },
					reqid,
				})
			}
		}
	}

	private send<T extends LiveStatusEvent>(event: T) {
		if (this.connection && this.isSocketOpen)
			if (event.reqid !== 0 && !event.reqid) {
				const newEvent = { ...event, reqid: this.reqid++ }
				this.send(newEvent)
			} else this.connection.send(JSON.stringify(event))
		else throw new Error('Cannot send Websocket message! Error: connection does not exist!')
	}

	/**
	 * Subscribes to the topic via WebSocket when it gets its first listener.
	 * The meta events (heartbeat, pong, …) are always sent, so they cannot be subscribed to.
	 */
	protected override onFirstListener(topic: keyof LiveStatusClientHandlers): void {
		if (Object.values<string>(SubscriptionName).includes(topic)) this.subscribe(topic as SubscriptionName)
	}

	/** Unsubscribes from the topic via WebSocket when its last listener is removed. */
	protected override onLastListener(topic: keyof LiveStatusClientHandlers): void {
		if (Object.values<string>(SubscriptionName).includes(topic)) this.unsubscribe(topic as SubscriptionName)
	}
}
