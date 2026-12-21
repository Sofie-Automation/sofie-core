import { wrapTranslatableMessageFromBlueprints } from '@sofie-automation/corelib/dist/TranslatableMessage'
import type { INotificationContent } from './NotificationsModel.js'
import {
	getAutoNoteLocalId,
	type INoteBase,
	isAutoNoteLocalId,
	isCoreNoteLocalId,
} from '@sofie-automation/corelib/dist/dataModel/Notes'
import type { BlueprintId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { IBlueprintNote } from '@sofie-automation/blueprints-integration'

export function convertNoteToNotification(note: INoteBase, blueprintIds: BlueprintId[]): INotificationContent {
	return {
		id: note.localId ?? getAutoNoteLocalId(note.message),
		severity: note.type,
		message: wrapTranslatableMessageFromBlueprints(note.message, blueprintIds),
		display: note.display,
	}
}

/** Add a note, replacing any earlier note with the same localId */
export function addNoteReplacingLocalId<T extends INoteBase>(notes: T[], note: T): void {
	if (note.localId) {
		const index = notes.findIndex((existing) => existing.localId === note.localId)
		if (index !== -1) notes.splice(index, 1)
	}
	notes.push(note)
}

/** Whether a note from a blueprint has a localId. JavaScript blueprints may leave it undefined */
export function hasBlueprintNoteLocalId(note: IBlueprintNote): note is IBlueprintNote & { localId: string } {
	return note.localId !== null && note.localId !== undefined
}

/**
 * Check a localId provided by a blueprint
 */
export function validateBlueprintNoteLocalId(localId: unknown): string {
	if (typeof localId !== 'string' || !localId) throw new Error('Note localId must be a non-empty string')
	if (isAutoNoteLocalId(localId) || isCoreNoteLocalId(localId))
		throw new Error(`Note localId "${localId}" uses a reserved prefix`)
	return localId
}

/** Convert a note from a blueprint into the internal form, without wrapping the message with namespaces */
export function convertBlueprintNote(note: IBlueprintNote): INoteBase {
	return {
		type: note.severity,
		message: {
			key: note.message.key,
			args: note.message.args,
		},
		localId: hasBlueprintNoteLocalId(note) ? validateBlueprintNoteLocalId(note.localId) : undefined,
		display: note.display ? [...note.display] : undefined,
	}
}
