import type { EntityType } from '#client-sdk/contracts/entities.js'
import type { ClientJSON } from '#client-sdk/client/index.js'

/** Where and how the client reaches Sofie's REST API, for actions. */
export interface RestApiOptions {
	/**
	 * The REST API's address, path included, e.g. `https://example.com/sofie/api/v1.0`.
	 * Default: http://localhost:3000/api/v1.0
	 */
	url?: string | URL
	/**
	 * Makes every REST request, in place of the global fetch.
	 * Wrap fetch to add headers (like auth), retries or logging.
	 * Default: the global fetch
	 */
	fetch?: typeof fetch
}

/**
 * The parts of a WebSocket the client uses.
 * The global WebSocket and the `ws` package's both fit it.
 */
export interface LsgWebSocket {
	/** The connection's state: 1 while open, as WebSocket.OPEN. */
	readonly readyState: number
	/** The address the connection was opened to. */
	readonly url: string
	/** Sends a message to the LSG. */
	send(data: string): void
	/** Closes the connection. */
	close(): void
	/** Listens for the connection opening, closing, failing and receiving messages. */
	addEventListener(
		type: 'open' | 'close' | 'error' | 'message',
		listener: (event: { type: string; data?: unknown }) => void
	): void
}

/** Where and how the client reaches the Live Status Gateway, for live state. */
export interface LsgApiOptions {
	/**
	 * The Live Status Gateway's address, path included, e.g. `wss://example.com/sofie/lsg`.
	 * http and https work too, as ws and wss.
	 * Default: ws://localhost:8080
	 */
	url?: string | URL
	/**
	 * Opens the connection to the LSG, in place of the global WebSocket. Called on every connect, reconnects included.
	 * Pass another implementation, or a subclass that adds headers (like auth): e.g. the `ws` package's WebSocket.
	 * Default: the global WebSocket
	 */
	WebSocket?: new (url: string) => LsgWebSocket
	/**
	 * How long to wait before reconnecting after the connection is lost or a connection attempt fails.
	 * Set to false to never reconnect automatically.
	 * Default: 3000
	 */
	reconnectDelayMs?: number | false
}

/** The options of new SofieClient(): every one has a default, so new SofieClient() works locally. */
export interface SofieClientOptions {
	/** Default: Sofie's REST API on localhost. */
	restAPI?: RestApiOptions
	/** Default: the LSG on localhost. */
	lsgAPI?: LsgApiOptions
	/**
	 * The entity types the client keeps cached from the start, so plain reads of them always find their data.
	 * Other types are only fetched while something observes them (useSofie, client.watch).
	 * A type's ancestors are tracked along with it, so its entities are never held back waiting for a parent.
	 * Default: 'all'
	 */
	track?: 'all' | readonly EntityType[]
	/**
	 * How long a type that isn't in track stays fetched after the last reaction stopped reading it.
	 * Keeps a remount or a route switch from dropping the data and fetching it again.
	 * Default: 5000
	 */
	untrackDelayMs?: number
	/**
	 * A snapshot to start from, instead of connecting to the LSG: the state then doesn't change.
	 * Actions still go to the REST API. See [Snapshots](https://sofie-automation.github.io/sofie-core/docs/next/client-sdk/snapshots).
	 */
	snapshot?: ClientJSON
}
