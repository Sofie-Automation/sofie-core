import type { NoteDisplayTarget, NoteSeverity } from '@sofie-automation/blueprints-integration'
import type { ITranslatableMessage } from '../TranslatableMessage.js'
import type { RundownId, SegmentId, PartId, PieceId } from './Ids.js'
import { getHash } from '../hash.js'

export interface INoteBase {
	type: NoteSeverity
	message: ITranslatableMessage
	/** Identifier of the note, unique within the Segment. When absent, one is generated from the message */
	localId?: string
	/** Where to display the note. Default: NotificationCenter */
	display?: NoteDisplayTarget[]
}

export interface TrackedNote extends GenericNote {
	rank: number
	origin: {
		name: string
		segmentName?: string
		rundownId?: RundownId
		segmentId?: SegmentId
		partId?: PartId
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
