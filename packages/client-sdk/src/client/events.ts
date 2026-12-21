import type { Studio } from '#client-sdk/structures/studio.js'
import type { Playlist } from '#client-sdk/structures/playlist.js'
import type { SofieClient } from '#client-sdk/client/index.js'

/** The events the SofieClient emits, with the arguments their listeners get. */
export interface ClientEvents {
	/**
	 * The first connection is up, and the always-tracked types hold Sofie's current state: read it here, then follow the changes.
	 * Not fired again on a reconnect.
	 * With the snapshot option, it fires right after the client is created, with the snapshot's state.
	 */
	clientReady: [client: SofieClient]
	/** Every connection, reconnects included. */
	connected: []
	/** The connection dropped. The client reconnects by itself, unless lsgAPI.reconnectDelayMs is false. */
	disconnected: []
	/** What the client is doing, for logging. */
	debug: [message: string]
	/** Something unexpected that the client recovered from. */
	warn: [message: string]
	/** A connection attempt or the connection failed, or a message from the LSG couldn't be read. */
	error: [error: Error]
	/** A studio was added in Sofie. Not fired when data fills in from tracking or a playlist switch. */
	studioCreate: [studio: Studio]
	/** oldStudio is a copy from before the change: it isn't kept up to date. */
	studioUpdate: [oldStudio: Studio, newStudio: Studio]
	/** A studio was removed in Sofie. Not fired when data empties from tracking or a playlist switch. */
	studioDelete: [studio: Studio]
	/** A playlist was added in Sofie. Not fired when data fills in from tracking or a playlist switch. */
	playlistCreate: [playlist: Playlist]
	/** oldPlaylist is a copy from before the change: it isn't kept up to date. */
	playlistUpdate: [oldPlaylist: Playlist, newPlaylist: Playlist]
	/** A playlist was removed in Sofie. Not fired when data empties from tracking or a playlist switch. */
	playlistDelete: [playlist: Playlist]
	/** The playlist went from inactive to on air or rehearsal. */
	playlistActivate: [playlist: Playlist]
	/** The playlist went from on air or rehearsal to inactive. */
	playlistDeactivate: [playlist: Playlist]
	/** The active playlist switched between on air and rehearsal. */
	playlistModeChange: [playlist: Playlist]
}
