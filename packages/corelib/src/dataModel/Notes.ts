import type { NoteDisplayTarget, NoteSeverity } from '@sofie-automation/blueprints-integration'
import type { ITranslatableMessage } from '../TranslatableMessage.js'
import type { RundownId, SegmentId, PartId, PieceId, PartInstanceId, RundownPlaylistId } from './Ids.js'
import type { ProtectedString } from '../protectedString.js'
import type { SetNonNullable } from 'type-fest'
import { getHash } from '../hash.js'

export interface INoteBase {
	type: NoteSeverity
	message: ITranslatableMessage
	/** Identifier of the note, unique within the Segment. When undefined, one is generated from the message */
	localId: string | undefined
	/** Where to display the note. Default: NotificationCenter */
	display: NoteDisplayTarget[] | undefined
}

export interface TrackedNote extends GenericNote {
	rank: number
	origin: {
		name: string
		segmentName?: string
		rundownId?: RundownId
		segmentId?: SegmentId
		partId?: PartId
		partInstanceId?: PartInstanceId
		pieceId?: PieceId
	}
}

export interface GenericNote extends INoteBase {
	origin: {
		name: string
	}
}
export interface RundownPlaylistNote extends INoteBase {
	origin: {
		name: string
	}
}
export interface RundownNote extends INoteBase {
	origin: {
		name: string
	}
}
export interface SegmentNote extends RundownNote {
	origin: {
		name: string
	}
}

export interface PartNote extends SegmentNote {
	origin: {
		name: string
		pieceId?: PieceId
	}
}

/** Prefix of generated localIds. Blueprints may not use it */
export const AUTO_NOTE_LOCAL_ID_PREFIX = 'auto:'

/**
 * Generate the localId for a note which was not given one
 * @param message The message, with or without namespaces. They are ignored, so that a stored message gives the same id as the original
 */
export function getAutoNoteLocalId(message: { key: string; args?: unknown }): string {
	return AUTO_NOTE_LOCAL_ID_PREFIX + getHash(JSON.stringify({ key: message.key, args: message.args }))
}

export function isAutoNoteLocalId(localId: string): boolean {
	return localId.startsWith(AUTO_NOTE_LOCAL_ID_PREFIX)
}

/** Prefix of the localIds of notifications from core, such as an error in `onTake`. Blueprints may not use it */
export const CORE_NOTE_LOCAL_ID_PREFIX = 'core:'

export function isCoreNoteLocalId(localId: string): boolean {
	return localId.startsWith(CORE_NOTE_LOCAL_ID_PREFIX)
}

export type UISegmentNoteId = ProtectedString<'UISegmentNote'>

/**
 * A note for a Segment, after resolving the notes which replace or suppress each other
 */
export interface UISegmentNote {
	_id: UISegmentNoteId
	playlistId: RundownPlaylistId
	rundownId: RundownId
	segmentId: SegmentId

	/** Where the note was produced: by blueprints during ingest or playout, or by core */
	source: 'ingest' | 'playout' | 'core'
	/** Rank of the Part the note belongs to, for ordering within the Segment. Absent for notes on the Segment */
	partRank?: number

	/** Unix timestamps of the notification, for notes from playout */
	created?: number
	modified?: number

	/** The note. `localId` and `display` are always set */
	note: SetNonNullable<TrackedNote, 'localId' | 'display'>
}
