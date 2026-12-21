import {
	type PackageInfo,
	type IShowStyleUserContext,
	NoteSeverity,
	type IBlueprintNote,
} from '@sofie-automation/blueprints-integration'
import type { ReadonlyDeep } from 'type-fest'
import type { WatchedPackagesHelper } from './watchedPackages.js'
import type { INoteBase } from '@sofie-automation/corelib/dist/dataModel/Notes'
import type { JobContext, ProcessedShowStyleCompound } from '../../jobs/index.js'
import type { ContextInfo } from './CommonContext.js'
import { ShowStyleContext } from './ShowStyleContext.js'
import { getMediaObjectDuration } from './lib.js'
import { addNoteReplacingLocalId, convertBlueprintNote } from '../../notifications/util.js'

export class ShowStyleUserContext extends ShowStyleContext implements IShowStyleUserContext {
	public readonly notes: INoteBase[] = []

	protected readonly jobContext: JobContext

	constructor(
		contextInfo: ContextInfo,
		context: JobContext,
		showStyleCompound: ReadonlyDeep<ProcessedShowStyleCompound>,
		private readonly watchedPackages: WatchedPackagesHelper
	) {
		super(
			contextInfo,
			context.studio,
			context.getStudioBlueprintConfig(),
			showStyleCompound,
			context.getShowStyleBlueprintConfig(showStyleCompound)
		)
		this.jobContext = context
	}

	notifyUserNote(note: IBlueprintNote): void {
		addNoteReplacingLocalId(this.notes, convertBlueprintNote(note))
	}

	notifyUserError(message: string, params?: { [key: string]: any }): void {
		this.notes.push({
			type: NoteSeverity.ERROR,
			localId: undefined,
			display: undefined,
			message: {
				key: message,
				args: params,
			},
		})
	}
	notifyUserWarning(message: string, params?: { [key: string]: any }): void {
		this.notes.push({
			type: NoteSeverity.WARNING,
			localId: undefined,
			display: undefined,
			message: {
				key: message,
				args: params,
			},
		})
	}

	notifyUserInfo(message: string, params?: { [key: string]: any }): void {
		this.notes.push({
			type: NoteSeverity.INFO,
			localId: undefined,
			display: undefined,
			message: {
				key: message,
				args: params,
			},
		})
	}

	getPackageInfo(packageId: string): Readonly<Array<PackageInfo.Any>> {
		return this.watchedPackages.getPackageInfo(packageId)
	}

	async hackGetMediaObjectDuration(mediaId: string): Promise<number | undefined> {
		return getMediaObjectDuration(this.jobContext, mediaId)
	}
}
