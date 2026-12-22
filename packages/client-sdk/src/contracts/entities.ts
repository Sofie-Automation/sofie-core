import type {
	AbSessionAssignment,
	ActivePlaylistTimingMode,
	BucketStatus,
	GlobalAdLibStatus,
	NotificationObj,
	OutputLayer,
	PackageInfoStatus,
	ResolvedPart,
	ResolvedPiece,
	ResolvedPlaylistEvent,
	ResolvedRundown,
	ResolvedSegment,
	SegmentCountdownType,
	SourceLayer,
	StudioEvent,
	TTimerStatus,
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
	/** Rundowns. */
	RUNDOWN = 'rundown',
	/** Segments. */
	SEGMENT = 'segment',
	/** Parts. */
	PART = 'part',
	/** Pieces. */
	PIECE = 'piece',
	/** Source layers. */
	SOURCE_LAYER = 'sourceLayer',
	/** Output layers. */
	OUTPUT_LAYER = 'outputLayer',
	/** T-timers. */
	T_TIMER = 'tTimer',
	/** Studios. */
	STUDIO = 'studio',
	/** AdLibs: rundown, global and bucket. */
	AD_LIB = 'adLib',
	/** Expected packages. */
	PACKAGE = 'package',
	/** Buckets. */
	BUCKET = 'bucket',
	/** Notifications. */
	NOTIFICATION = 'notification',
	/** AB sessions. */
	AB_SESSION = 'abSession',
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

export type RundownEntity = Omit<ResolvedRundown, 'segments'> & {
	playlistId: string
}

/** The segment timing of every topic that has it, as one object. Its start and end aren't used, so they're left out. */
export type SegmentTimingEntity = Omit<ResolvedSegment['timing'], 'startMs' | 'endMs'> & {
	/** From the segments topic, as the other fields below. */
	expectedDurationMs?: number
	countdownType?: SegmentCountdownType
	playedOut?: TimerState | null
	remaining?: TimerState | null
}

/** From the resolvedPlaylist topic; the segments topic adds to its timing. */
export type SegmentEntity = Omit<ResolvedSegment, 'parts' | 'sourceLayers' | 'outputLayers' | 'timing'> & {
	rundownId: string
	timing: SegmentTimingEntity
}

/** The part timing of every topic that has it, as one object. */
export type PartTimingEntity = ResolvedPart['timing'] & {
	/** From the activePlaylist topic, only for the part on air, as freezeCountdown. */
	remaining?: TimerState | null
	freezeCountdown?: TimerState | null
}

/** From the resolvedPlaylist topic; the activePlaylist topic adds to its timing. */
export type PartEntity = Omit<ResolvedPart, 'pieces' | 'timing'> & {
	segmentId: string
	timing: PartTimingEntity
}

/**
 * From the resolvedPlaylist topic; the activePieces topic adds to it.
 * Its AB session assignments stay on it too, so a piece knows its sessions without a lookup.
 */
export type PieceEntity = ResolvedPiece & {
	/** The piece in this part: the LSG repeats a piece that spans parts, such as an infinite, in each of them, with its own instance. */
	id: string
	/** The id of the piece in Sofie, the same in every part it spans. */
	pieceId: string
	partId: string
	/** True while the piece is on air (from the activePieces topic); absent otherwise. */
	isActive?: boolean
}

// The LSG lists the layers per segment, but they belong to the show style: the same layer shows up in many segments.
// So they hang under the playlist, once each. Which layers a segment uses follows from its pieces.
export type SourceLayerEntity = SourceLayer & {
	playlistId: string
}

export type OutputLayerEntity = OutputLayer & {
	playlistId: string
}

/** A t-timer has only an index, so its id is made from the playlist id and that index. */
export type TTimerEntity = TTimerStatus & {
	id: string
	playlistId: string
}

// From the studio topic.
export type StudioEntity = Omit<StudioEvent, 'event' | 'id' | 'playlists'> & {
	id: string
}

// From the adLibs and buckets topics.
/** Where an adLib lives: a part (rundown adLib), the playlist (global adLib) or a bucket. */
export type AdLibParent =
	| { type: EntityType.PART; id: string }
	| { type: EntityType.PLAYLIST; id: string }
	| { type: EntityType.BUCKET; id: string }

/**
 * Rundown, global and bucket adLibs as one type: they only differ in where they live.
 * Its segment isn't stored: it is derived through the part.
 */
export type AdLibEntity = GlobalAdLibStatus & {
	parent: AdLibParent
	/** Its index in the list the gateway sent it in, which Sofie sorts: it orders the adLib among its siblings. */
	order: number
	/** Only bucket adLibs carry it. */
	externalId?: string
}

// From the packages topic.
/** A package has no id of its own, so its id is made from its piece (or adLib) and its name. */
export type PackageEntity = PackageInfoStatus & {
	id: string
	playlistId: string
}

// From the buckets topic.
export type BucketEntity = Omit<BucketStatus, 'adLibs'>

// From the activePieces topic.
/**
 * An AB playback session of the active playlist, with the player it got.
 * Only sessions of pieces on air are known: the LSG doesn't send lookahead sessions, pools or free players yet.
 * A session has no id of its own, and its name is only unique within its pool, so its id is made from both.
 */
export type AbSessionEntity = AbSessionAssignment & {
	id: string
	playlistId: string
}

// From the notifications topic.
export type NotificationEntity = NotificationObj & {
	id: string
}

export interface Entities {
	[EntityType.PLAYLIST]: PlaylistEntity
	[EntityType.RUNDOWN]: RundownEntity
	[EntityType.SEGMENT]: SegmentEntity
	[EntityType.PART]: PartEntity
	[EntityType.PIECE]: PieceEntity
	[EntityType.SOURCE_LAYER]: SourceLayerEntity
	[EntityType.OUTPUT_LAYER]: OutputLayerEntity
	[EntityType.T_TIMER]: TTimerEntity
	[EntityType.STUDIO]: StudioEntity
	[EntityType.AD_LIB]: AdLibEntity
	[EntityType.PACKAGE]: PackageEntity
	[EntityType.BUCKET]: BucketEntity
	[EntityType.NOTIFICATION]: NotificationEntity
	[EntityType.AB_SESSION]: AbSessionEntity
}
