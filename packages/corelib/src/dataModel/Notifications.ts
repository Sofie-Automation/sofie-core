import type { NoteDisplayTarget, NoteSeverity } from '@sofie-automation/blueprints-integration'
import type { NotificationId, PartInstanceId, PieceInstanceId, RundownId, RundownPlaylistId, StudioId } from './Ids.js'
import type { ITranslatableMessage } from '../TranslatableMessage.js'

/**
 * This describes a notification that should be shown to a user, or a marker that suppresses one
 * These can come from various sources, and are added and removed dynamically during system usage
 */
export type DBNotificationObj = DBNotificationContent | DBNotificationClear

interface DBNotificationBase {
	_id: NotificationId

	/**
	 * Used to group a certain group of notifications
	 * Each source of these notifications should use its own value, so that it can find and cleanup after itself when appropriate
	 * Typically, a method will clear all previous notifications for a category when it is called, and then possibly add new ones
	 * This is a technical value, not intended to be conusmed outside of the generation/update logic
	 */
	category: string

	/**
	 * Unique id for this notification within the category
	 * For a PartInstance, this replaces any note with the same localId in the Segment
	 */
	localId: string

	// type: 'event' | 'persistent'

	/** Description of what the notification is related to */
	relatedTo: DBNotificationTarget

	created: number // unix timestamp
	modified: number // unix timestamp

	// /**
	//  * When set, the notification will be automatically dismissed after this time
	//  * For events, this is typically set to less than a minute
	//  * For persistent notifications, this is never set
	//  */
	// autoTimeout?: number // unix timestamp
}

export interface DBNotificationContent extends DBNotificationBase {
	cleared?: undefined

	severity: NoteSeverity
	message: ITranslatableMessage
	/** Where to display the notification. Default: NotificationCenter */
	display?: NoteDisplayTarget[]
}

/**
 * A marker which suppresses any other notification or note with the same localId
 */
export interface DBNotificationClear extends DBNotificationBase {
	cleared: true
}

export function isNotificationCleared(obj: DBNotificationObj): obj is DBNotificationClear {
	return obj.cleared === true
}

export type DBNotificationTarget =
	// | DBNotificationTargetEverywhere
	// | DBNotificationTargetStudio
	| DBNotificationTargetRundown
	// | DBNotificationTargetSegment
	// | DBNotificationTargetPart
	// | DBNotificationTargetPiece
	| DBNotificationTargetRundownPlaylist
	| DBNotificationTargetPartInstance
	| DBNotificationTargetPieceInstance

export enum DBNotificationTargetType {
	// EVERYWHERE = 'everywhere',
	// STUDIO = 'studio',
	RUNDOWN = 'rundown',
	// SEGMENT = 'segment',
	// PART = 'part',
	// PIECE = 'piece',
	PLAYLIST = 'playlist',
	PARTINSTANCE = 'partInstance',
	PIECEINSTANCE = 'pieceInstance',
}

// export interface DBNotificationTargetEverywhere {
// 	type: DBNotificationTargetType.EVERYWHERE
// }

// export interface DBNotificationTargetStudio {
// 	type: DBNotificationTargetType.STUDIO
// 	studioId: StudioId
// }

export interface DBNotificationTargetRundown {
	type: DBNotificationTargetType.RUNDOWN
	studioId: StudioId
	rundownId: RundownId
}

// export interface DBNotificationTargetSegment {
// 	type: DBNotificationTargetType.SEGMENT
// 	studioId: StudioId
// 	rundownId: RundownId
// 	segmentId: SegmentId
// }

// export interface DBNotificationTargetPart {
// 	type: DBNotificationTargetType.PART
// 	studioId: StudioId
// 	rundownId: RundownId
// 	// segmentId: SegmentId
// 	partId: PartId
// }

// export interface DBNotificationTargetPiece {
// 	type: DBNotificationTargetType.PIECE
// 	studioId: StudioId
// 	rundownId: RundownId
// 	// segmentId: SegmentId
// 	partId: PartId
// 	pieceId: PieceId
// }

export interface DBNotificationTargetRundownPlaylist {
	type: DBNotificationTargetType.PLAYLIST
	studioId: StudioId
	playlistId: RundownPlaylistId
}

export interface DBNotificationTargetPartInstance {
	type: DBNotificationTargetType.PARTINSTANCE
	studioId: StudioId
	rundownId: RundownId
	partInstanceId: PartInstanceId
}

export interface DBNotificationTargetPieceInstance {
	type: DBNotificationTargetType.PIECEINSTANCE
	studioId: StudioId
	rundownId: RundownId
	partInstanceId: PartInstanceId
	pieceInstanceId: PieceInstanceId
}

const PART_INSTANCE_NOTES_CATEGORY = 'partInstanceNotes'

/** Category for the notes with a localId set by blueprints on a PartInstance. It is never cleared in bulk */
export function getPartInstanceNotesCategory(partInstanceId: PartInstanceId): string {
	return `${PART_INSTANCE_NOTES_CATEGORY}:${partInstanceId}`
}

/** Whether a full category name, including its prefix, is for the notes set by blueprints on a PartInstance */
export function isPartInstanceNotesCategory(category: string): boolean {
	return category.includes(`:${PART_INSTANCE_NOTES_CATEGORY}:`)
}
