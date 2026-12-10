import {
	PackageInfo,
	ISegmentUserContext,
	NoteSeverity,
	type IBlueprintSegmentNote,
} from '@sofie-automation/blueprints-integration'
import type { ReadonlyDeep } from 'type-fest'
import { DBRundown } from '@sofie-automation/corelib/dist/dataModel/Rundown'
import { WatchedPackagesHelper } from './watchedPackages.js'
import { JobContext, ProcessedShowStyleCompound } from '../../jobs/index.js'
import { ContextInfo } from './CommonContext.js'
import { RundownContext } from './RundownContext.js'
import { INoteBase } from '@sofie-automation/corelib/dist/dataModel/Notes'
import { getMediaObjectDuration } from './lib.js'
import { convertBlueprintNote } from '../../notifications/util.js'

export interface RawPartNote extends INoteBase {
	partExternalId: string | undefined
}

export class SegmentUserContext extends RundownContext implements ISegmentUserContext {
	public readonly notes: RawPartNote[] = []

	private readonly jobContext: JobContext

	constructor(
		contextInfo: ContextInfo,
		context: JobContext,
		showStyleCompound: ReadonlyDeep<ProcessedShowStyleCompound>,
		rundown: ReadonlyDeep<DBRundown>,
		private readonly watchedPackages: WatchedPackagesHelper
	) {
		super(
			contextInfo,
			context.studio,
			context.getStudioBlueprintConfig(),
			showStyleCompound,
			context.getShowStyleBlueprintConfig(showStyleCompound),
			rundown
		)
		this.jobContext = context
	}

	notifyUserNote(note: IBlueprintSegmentNote): void {
		this.notes.push({
			...convertBlueprintNote(note),
			partExternalId: note.partExternalId,
		})
	}

	notifyUserError(message: string, params?: { [key: string]: any }, partExternalId?: string): void {
		this.notes.push({
			type: NoteSeverity.ERROR,
			localId: undefined,
			display: undefined,
			message: {
				key: message,
				args: params,
			},
			partExternalId: partExternalId,
		})
	}
	notifyUserWarning(message: string, params?: { [key: string]: any }, partExternalId?: string): void {
		this.notes.push({
			type: NoteSeverity.WARNING,
			localId: undefined,
			display: undefined,
			message: {
				key: message,
				args: params,
			},
			partExternalId: partExternalId,
		})
	}

	notifyUserInfo(message: string, params?: { [key: string]: any }, partExternalId?: string): void {
		this.notes.push({
			type: NoteSeverity.INFO,
			localId: undefined,
			display: undefined,
			message: {
				key: message,
				args: params,
			},
			partExternalId: partExternalId,
		})
	}

	getPackageInfo(packageId: string): Readonly<Array<PackageInfo.Any>> {
		return this.watchedPackages.getPackageInfo(packageId)
	}

	async hackGetMediaObjectDuration(mediaId: string): Promise<number | undefined> {
		return getMediaObjectDuration(this.jobContext, mediaId)
	}
}
