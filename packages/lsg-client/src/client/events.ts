import type { Studio } from '#lsg-client/structures/studio.js'
import type { Playlist } from '#lsg-client/structures/playlist.js'
import type { Rundown } from '#lsg-client/structures/rundown.js'
import type { Segment } from '#lsg-client/structures/segment.js'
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
	playlistCreate: [playlist: Playlist]
	/** oldPlaylist is a copy from before the change: it isn't kept up to date. */
	playlistUpdate: [oldPlaylist: Playlist, newPlaylist: Playlist]
	playlistDelete: [playlist: Playlist]
	/** The playlist went from inactive to on air or rehearsal. */
	playlistActivate: [playlist: Playlist]
	/** The playlist went from on air or rehearsal to inactive. */
	playlistDeactivate: [playlist: Playlist]
	/** The active playlist switched between on air and rehearsal. */
	playlistModeChange: [playlist: Playlist]
	rundownCreate: [rundown: Rundown]
	/** oldRundown is a copy from before the change: it isn't kept up to date. */
	rundownUpdate: [oldRundown: Rundown, newRundown: Rundown]
	rundownDelete: [rundown: Rundown]
	/** The active playlist's current part moved into another rundown. previousRundown is undefined on the first take. */
	rundownChange: [rundown: Rundown, previousRundown: Rundown | undefined]
	segmentCreate: [segment: Segment]
	/** oldSegment is a copy from before the change: it isn't kept up to date. */
	segmentUpdate: [oldSegment: Segment, newSegment: Segment]
	segmentDelete: [segment: Segment]
	/** The active playlist's current part moved into another segment. previousSegment is undefined on the first take. */
	segmentChange: [segment: Segment, previousSegment: Segment | undefined]
}

/** The raw LSG messages the client passes on, under their topic name. */
export type LSGClientEvents = { [E in LSGEvents]: [data: unknown] }
