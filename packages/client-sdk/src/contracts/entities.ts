import type {
	ActivePlaylistTimingMode,
	ResolvedPlaylistEvent,
	StudioEvent,
} from '@sofie-automation/live-status-gateway-api/dist'
import type { TimerState } from '#client-sdk/structures/timing/timer.js'

// The entities the data sources (the legacy mapper now, the granular LSG later) hand to the registry.
// They are internal: they carry their parent's id, which is never exposed to end consumers.
// Each entity is flat: its children are left out, and the id of its direct parent is added.
// Grandparents aren't stored: they are derived through the parent, so they can't go stale when an entity moves.
// Children don't get id lists: the registry links them to their parent through the parent id.
// Pieces, layers, t-timers and the entities of the other LSG topics have no structures yet: sources emit them, but nothing in the registry listens.
// Every LSG topic gets entity types of its own, even where it describes the same thing as another topic (e.g. a segment).
// The structures combine them later: the state of a part can depend on more than one topic.

/** The kinds of data the client keeps, e.g. for the track option. */
export enum EntityType {
	/** Playlists. */
	PLAYLIST = 'playlist',
	/** Studios. */
	STUDIO = 'studio',
}

/** The playlist timing of every topic that has it, as one object. */
export type PlaylistTimingEntity = {
	/** The resolvedPlaylist topic only knows forward and back timing; the activePlaylist topic refines it. */
	mode: ActivePlaylistTimingMode
	startedPlayback?: number
	/** From the activePlaylist topic. */
	expectedStart?: number
	expectedDurationMs?: number
	expectedEnd?: number
	/** From the activePlaylist topic. The time left to play. Null without published timing. */
	remainingDuration?: TimerState | null
	/** From the activePlaylist topic. When the playlist is now expected to end: its zero time. Null without published timing. */
	estimatedEnd?: TimerState | null
	/** From the activePlaylist topic. Time in hand: positive when ahead of schedule. Null without published timing, or with no schedule. */
	timeInHand?: TimerState | null
}

type ResolvedPlaylistFields = Omit<ResolvedPlaylistEvent, 'event' | 'rundowns' | 'tTimers' | 'timing'>

/**
 * From the studio and resolvedPlaylist topics; the activePlaylist topic adds to it.
 * The studio lists every playlist, the resolvedPlaylist topic only the active one: the fields only that one sends are missing on the others.
 */
export type PlaylistEntity = Pick<
	ResolvedPlaylistFields,
	'id' | 'externalId' | 'name' | 'activationStatus' | 'additionalProperties'
> &
	Partial<ResolvedPlaylistFields> & {
		/** From the studio topic. */
		studioId?: string
		timing?: PlaylistTimingEntity
	}

// From the studio topic.
export type StudioEntity = Omit<StudioEvent, 'event' | 'id' | 'playlists'> & {
	id: string
}

export interface Entities {
	[EntityType.PLAYLIST]: PlaylistEntity
	[EntityType.STUDIO]: StudioEntity
}
