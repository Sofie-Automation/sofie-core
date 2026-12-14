import type { Studio } from '#lsg-client/structures/studio.js'
import type { LSGEvents } from '#lsg-client/handlers/lsgHandler.js'
import type { SofieClient } from '#lsg-client/client/index.js'

/** The events the SofieClient emits, with the arguments their listeners get. */
export interface ClientEvents {
	/** The first connection is up. Not fired again on a reconnect. */
	clientReady: [client: SofieClient]
	/** Every connection, reconnects included. */
	connected: []
	disconnected: []
	/** What the client is doing, for logging. */
	debug: [message: string]
	/** Something unexpected that the client recovered from. */
	warn: [message: string]
	error: [error: Error]
	studioCreate: [studio: Studio]
	/** oldStudio is a copy from before the change: it isn't kept up to date. */
	studioUpdate: [oldStudio: Studio, newStudio: Studio]
	studioDelete: [studio: Studio]
}

/** The raw LSG messages the client passes on, under their topic name. */
export type LSGClientEvents = { [E in LSGEvents]: [data: unknown] }
