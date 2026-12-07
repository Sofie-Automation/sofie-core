import type { BlueprintId, PartInstanceId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { INoteBase } from '@sofie-automation/corelib/dist/dataModel/Notes'
import type { DBPartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import type { ReadonlyDeep } from 'type-fest'
import type { INotificationsModel, INotificationTargetPartInstance } from './NotificationsModel.js'
import { convertNoteToNotification, validateBlueprintNoteLocalId } from './util.js'
import type { PlayoutModel } from '../playout/model/PlayoutModel.js'
import type { PlayoutPartInstanceModel } from '../playout/model/PlayoutPartInstanceModel.js'
import { assertNever } from '@sofie-automation/corelib/dist/lib'

/**
 * Notes set by blueprints with a localId during playout belong to a PartInstance.
 * They are stored in a category owned by that PartInstance, which is never cleared in bulk,
 * so they remain until the PartInstance is reset or removed, or they are explicitly removed
 */
export function getPartInstanceNotesCategory(partInstanceId: PartInstanceId): string {
	return `partInstanceNotes:${partInstanceId}`
}

function getTarget(
	partInstance: ReadonlyDeep<Pick<DBPartInstance, '_id' | 'rundownId'>>
): INotificationTargetPartInstance {
	return {
		type: 'partInstance',
		rundownId: partInstance.rundownId,
		partInstanceId: partInstance._id,
	}
}

/**
 * Set a note with a localId on a PartInstance
 */
export function setPartInstanceNote(
	notificationsModel: INotificationsModel,
	blueprintId: BlueprintId,
	partInstance: ReadonlyDeep<Pick<DBPartInstance, '_id' | 'rundownId'>>,
	note: INoteBase
): void {
	if (!note.localId) throw new Error('A PartInstance note must have a localId')

	notificationsModel.setNotification(getPartInstanceNotesCategory(partInstance._id), {
		...convertNoteToNotification(note, [blueprintId]),
		relatedTo: getTarget(partInstance),
	})
}

/**
 * Suppress any note with this localId in the Segment of the PartInstance
 */
export function suppressPartInstanceNote(
	notificationsModel: INotificationsModel,
	partInstance: ReadonlyDeep<Pick<DBPartInstance, '_id' | 'rundownId'>>,
	localId: string
): void {
	notificationsModel.setNotification(getPartInstanceNotesCategory(partInstance._id), {
		id: validateBlueprintNoteLocalId(localId),
		cleared: true,
		relatedTo: getTarget(partInstance),
	})
}

/**
 * Remove a note or suppression with this localId, previously set on the PartInstance
 */
export function removePartInstanceNote(
	notificationsModel: INotificationsModel,
	partInstance: ReadonlyDeep<Pick<DBPartInstance, '_id' | 'rundownId'>>,
	localId: string
): void {
	notificationsModel.clearNotification(
		getPartInstanceNotesCategory(partInstance._id),
		validateBlueprintNoteLocalId(localId)
	)
}

/**
 * Implementation of `IPlayoutUserNotesContext` for notes with a localId, for contexts which can operate on the current or next PartInstance
 */
export class PlayoutPartInstanceNotesHelper {
	readonly #playoutModel: PlayoutModel
	readonly #blueprintId: BlueprintId
	readonly #defaultPart: 'current' | 'next' | 'currentOrNext'

	constructor(
		playoutModel: PlayoutModel,
		blueprintId: BlueprintId,
		defaultPart: 'current' | 'next' | 'currentOrNext'
	) {
		this.#playoutModel = playoutModel
		this.#blueprintId = blueprintId
		this.#defaultPart = defaultPart
	}

	#getPartInstance(part: 'current' | 'next' | undefined): ReadonlyDeep<DBPartInstance> {
		const selected = part ?? this.#defaultPart

		let partInstance: PlayoutPartInstanceModel | null
		switch (selected) {
			case 'current':
				partInstance = this.#playoutModel.currentPartInstance
				break
			case 'next':
				partInstance = this.#playoutModel.nextPartInstance
				break
			case 'currentOrNext':
				partInstance = this.#playoutModel.currentPartInstance ?? this.#playoutModel.nextPartInstance
				break
			default:
				assertNever(selected)
				partInstance = null
				break
		}

		if (!partInstance) throw new Error(`No ${selected} PartInstance for the note to belong to`)
		return partInstance.partInstance
	}

	setNote(note: INoteBase, part: 'current' | 'next' | undefined): void {
		setPartInstanceNote(this.#playoutModel, this.#blueprintId, this.#getPartInstance(part), note)
	}

	suppressNote(localId: string, part: 'current' | 'next' | undefined): void {
		suppressPartInstanceNote(this.#playoutModel, this.#getPartInstance(part), localId)
	}

	removeNote(localId: string, part: 'current' | 'next' | undefined): void {
		removePartInstanceNote(this.#playoutModel, this.#getPartInstance(part), localId)
	}
}
