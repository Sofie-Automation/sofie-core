import { NoteSeverity, type IRundownUserContext, type IBlueprintNote } from '@sofie-automation/blueprints-integration'
import type { INoteBase } from '@sofie-automation/corelib/dist/dataModel/Notes'
import { RundownContext } from './RundownContext.js'
import { addNoteReplacingLocalId, convertBlueprintNote } from '../../notifications/util.js'

export class RundownUserContext extends RundownContext implements IRundownUserContext {
	public readonly notes: INoteBase[] = []

	notifyUserNote(note: IBlueprintNote): void {
		addNoteReplacingLocalId(this.notes, convertBlueprintNote(note))
	}

	notifyUserError(message: string, params?: { [key: string]: any }): void {
		this.addNote(NoteSeverity.ERROR, message, params)
	}
	notifyUserWarning(message: string, params?: { [key: string]: any }): void {
		this.addNote(NoteSeverity.WARNING, message, params)
	}
	notifyUserInfo(message: string, params?: { [key: string]: any }): void {
		this.addNote(NoteSeverity.INFO, message, params)
	}
	private addNote(type: NoteSeverity, message: string, params?: { [key: string]: any }) {
		this.notes.push({
			type: type,
			localId: undefined,
			display: undefined,
			message: {
				key: message,
				args: params,
			},
		})
	}
}
