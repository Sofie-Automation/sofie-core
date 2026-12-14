import type EventEmitter from 'eventemitter3'
import { SofieClient } from '#lsg-client/client/index.js'
import { LiveStatusGatewayClient, LiveStatusHandlers } from '#lsg-client/connection/lsgConnection.js'
import type { Unsubscribe } from '#lsg-client/contracts/eventSource.js'

/** A message the current LSG protocol can send, named as in the LSG schema. */
export type LegacyLsgTopic = keyof LiveStatusHandlers
export type LegacyLsgListener<K extends LegacyLsgTopic> = (...args: LiveStatusHandlers[K]) => void

export interface ILegacyLsgSubscribable {
	/**
	 * The first listener on a topic subscribes to it, and removing the last one unsubscribes.
	 * pong, heartbeat and subscriptionStatus are always sent by the LSG, so listening to them sends nothing.
	 */
	on<K extends LegacyLsgTopic>(topic: K, listener: LegacyLsgListener<K>): Unsubscribe
}

export interface ILegacyLsgActionable {
	ping: () => void
	subscribe: () => void
}

// Subscribes to the topics of the current (monolithic) LSG protocol through the shared connection.
// The socket, the subscriptions on the wire and the message parsing are owned by the LiveStatusGatewayClient.
export class LegacyLSGHandler implements ILegacyLsgSubscribable {
	/** Unsubscribe functions of the listeners that re-emit an LSG event on the SofieClient, one per event the client listens to. */
	private readonly forwarders = new Map<LegacyLsgTopic, Unsubscribe>()

	constructor(
		private readonly client: SofieClient,
		private readonly connection: LiveStatusGatewayClient
	) {}

	on<K extends LegacyLsgTopic>(topic: K, listener: LegacyLsgListener<K>): Unsubscribe {
		return this.connection.on(topic, listener)
	}

	ensureSubscribed(topic: LegacyLsgTopic): void {
		if (this.forwarders.has(topic)) return

		this.forwarders.set(
			topic,
			// Not every legacy topic is one of the client's events, so the client's typed emit doesn't take it.
			this.on(topic, (data: unknown) => (this.client as EventEmitter).emit(topic, data))
		)
	}

	maybeUnsubscribe(topic: LegacyLsgTopic): void {
		const unsubscribe = this.forwarders.get(topic)
		if (!unsubscribe) return

		this.forwarders.delete(topic)
		unsubscribe()
	}
}
