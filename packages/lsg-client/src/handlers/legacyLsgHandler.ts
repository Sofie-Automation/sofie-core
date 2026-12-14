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
	constructor(private readonly connection: LiveStatusGatewayClient) {}

	on<K extends LegacyLsgTopic>(topic: K, listener: LegacyLsgListener<K>): Unsubscribe {
		return this.connection.on(topic, listener)
	}
}
