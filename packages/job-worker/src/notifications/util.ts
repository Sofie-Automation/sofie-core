import { wrapTranslatableMessageFromBlueprints } from '@sofie-automation/corelib/dist/TranslatableMessage'
import type { INotificationContent } from './NotificationsModel.js'
import { getAutoNoteLocalId, INoteBase, isAutoNoteLocalId } from '@sofie-automation/corelib/dist/dataModel/Notes'
import { BlueprintId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { IBlueprintNote } from '@sofie-automation/blueprints-integration'

export function convertNoteToNotification(note: INoteBase, blueprintIds: BlueprintId[]): INotificationContent {
	return {
		id: note.localId ?? getAutoNoteLocalId(note.message),
		severity: note.type,
		message: wrapTranslatableMessageFromBlueprints(note.message, blueprintIds),
		display: note.display,
	}
}

/**
 * Whether a note from a blueprint has a localId. Blueprints written in JavaScript may leave it undefined
 */
export function hasBlueprintNoteLocalId(note: IBlueprintNote): note is IBlueprintNote & { localId: string } {
	return note.localId !== null && note.localId !== undefined
}

/**
 * Check a localId provided by a blueprint
 */
export function validateBlueprintNoteLocalId(localId: unknown): string {
	if (typeof localId !== 'string' || !localId) throw new Error('Note localId must be a non-empty string')
	if (isAutoNoteLocalId(localId)) throw new Error(`Note localId "${localId}" uses a reserved prefix`)
	return localId
}

/**
 * Convert a note provided by a blueprint into the internal form. The message is not yet wrapped with namespaces
 */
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
