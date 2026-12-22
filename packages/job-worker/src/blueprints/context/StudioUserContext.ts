import { type IStudioUserContext, NoteSeverity, type IBlueprintNote } from '@sofie-automation/blueprints-integration'
import type { ReadonlyDeep } from 'type-fest'
import type { ProcessedStudioConfig } from '../config.js'
import type { INoteBase } from '@sofie-automation/corelib/dist/dataModel/Notes'
import type { ContextInfo } from './CommonContext.js'
import { StudioContext } from './StudioContext.js'
import type { JobStudio } from '../../jobs/index.js'
import { addNoteReplacingLocalId, convertBlueprintNote } from '../../notifications/util.js'

export class StudioUserContext extends StudioContext implements IStudioUserContext {
	public readonly notes: INoteBase[] = []

	constructor(
		contextInfo: ContextInfo,
		studio: ReadonlyDeep<JobStudio>,
		studioBlueprintConfig: ProcessedStudioConfig
	) {
		super(contextInfo, studio, studioBlueprintConfig)
	}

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
