import { PieceInstanceId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { PieceInstance } from '@sofie-automation/corelib/dist/dataModel/PieceInstance'
import { clone, normalizeArrayToMap, omit } from '@sofie-automation/corelib/dist/lib'
import { protectString, protectStringArray, unprotectStringArray } from '@sofie-automation/corelib/dist/protectedString'
import { PlayoutPartInstanceModel } from '../../playout/model/PlayoutPartInstanceModel.js'
import { PlayoutModel } from '../../playout/model/PlayoutModel.js'
import type { ReadonlyDeep } from 'type-fest'
import type { DBPartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import _ from 'underscore'
import { ContextInfo } from './CommonContext.js'
import { RundownUserContext } from './RundownUserContext.js'
import {
	ISyncIngestUpdateToPartInstanceContext,
	IBlueprintPiece,
	IBlueprintPieceInstance,
	OmitId,
	IBlueprintMutatablePart,
	IBlueprintMutatablePartInstance,
	IBlueprintPartInstance,
	SomeContent,
	WithTimeline,
	Time,
	IPlaylistTTimer,
} from '@sofie-automation/blueprints-integration'
import { postProcessPieces, postProcessTimelineObjects } from '../postProcess.js'
import { sanitisePieceBrandingFromBlueprint } from '../postProcessBranding.js'
import {
	IBlueprintPieceObjectsSampleKeys,
	convertPieceInstanceToBlueprints,
	convertPartInstanceToBlueprints,
	convertPartialBlueprintMutablePartToCore,
	convertPartialBlueprintMutatablePartInstanceToCore,
} from './lib.js'
import { DBRundown } from '@sofie-automation/corelib/dist/dataModel/Rundown'
import { JobContext, JobStudio, ProcessedShowStyleCompound } from '../../jobs/index.js'
import {
	PieceTimelineObjectsBlob,
	serializePieceTimelineObjectsBlob,
} from '@sofie-automation/corelib/dist/dataModel/Piece'
import { EXPECTED_INGEST_TO_PLAYOUT_TIME } from '@sofie-automation/shared-lib/dist/core/constants'
import { getCurrentTime } from '../../lib/index.js'
import { TTimersService } from './services/TTimersService.js'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { RundownTTimer, RundownTTimerIndex } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/TTimers'
import type { IBlueprintNote } from '@sofie-automation/blueprints-integration'
import {
	removePartInstanceNote,
	setPartInstanceNote,
	suppressPartInstanceNote,
} from '../../notifications/partInstanceNotes.js'
import {
	convertBlueprintNote,
	hasBlueprintNoteLocalId,
	validateBlueprintNoteLocalId,
} from '../../notifications/util.js'

export class SyncIngestUpdateToPartInstanceContext
	extends RundownUserContext
	implements ISyncIngestUpdateToPartInstanceContext
{
	readonly #context: JobContext
	readonly #playoutModel: PlayoutModel
	readonly #proposedPieceInstances: Map<PieceInstanceId, ReadonlyDeep<PieceInstance>>
	readonly #tTimersService: TTimersService
	readonly #changedTTimers = new Map<RundownTTimerIndex, RundownTTimer>()

	/** Changes to the notes with a localId, to be applied if the sync succeeds */
	readonly #pendingNoteChanges: Array<() => void> = []

	#partInstance: PlayoutPartInstanceModel | null

	public get hasRemovedPartInstance(): boolean {
		return !this.#partInstance
	}

	public get changedTTimers(): RundownTTimer[] {
		return Array.from(this.#changedTTimers.values())
	}

	public get startedPlayback(): Time | undefined {
		return this.#playoutModel.playlist.startedPlayback
	}

	constructor(
		context: JobContext,
		playoutModel: PlayoutModel,
		contextInfo: ContextInfo,
		studio: ReadonlyDeep<JobStudio>,
		showStyleCompound: ReadonlyDeep<ProcessedShowStyleCompound>,
		playlist: ReadonlyDeep<DBRundownPlaylist>,
		rundown: ReadonlyDeep<DBRundown>,
		partInstance: PlayoutPartInstanceModel,
		proposedPieceInstances: ReadonlyDeep<PieceInstance[]>,
		private playStatus: 'previous' | 'current' | 'next'
	) {
		super(
			contextInfo,
			studio,
			context.getStudioBlueprintConfig(),
			showStyleCompound,
			context.getShowStyleBlueprintConfig(showStyleCompound),
			rundown
		)

		this.#context = context
		this.#playoutModel = playoutModel
		this.#partInstance = partInstance

		this.#proposedPieceInstances = normalizeArrayToMap(proposedPieceInstances, '_id')
		this.#tTimersService = new TTimersService(
			playlist.tTimers,
			(updatedTimer) => {
				this.#changedTTimers.set(updatedTimer.index, updatedTimer)
			},
			this.#playoutModel,
			this.#context
		)
	}

	notifyUserNote(note: IBlueprintNote): void {
		if (!hasBlueprintNoteLocalId(note)) {
			super.notifyUserNote(note)
		} else {
			const partInstance = this.#getNotesPartInstance()
			// Clone, as the blueprint may reuse the args before this is applied
			const convertedNote = clone(convertBlueprintNote(note))
			this.#pendingNoteChanges.push(() =>
				setPartInstanceNote(this.#playoutModel, this.showStyleCompound.blueprintId, partInstance, convertedNote)
			)
		}
	}
	suppressUserNote(localId: string): void {
		const partInstance = this.#getNotesPartInstance()
		validateBlueprintNoteLocalId(localId)
		this.#pendingNoteChanges.push(() => suppressPartInstanceNote(this.#playoutModel, partInstance, localId))
	}
	removeUserNote(localId: string): void {
		const partInstance = this.#getNotesPartInstance()
		validateBlueprintNoteLocalId(localId)
		this.#pendingNoteChanges.push(() => removePartInstanceNote(this.#playoutModel, partInstance, localId))
	}
	/** Apply the changes to the notes with a localId. This should only be called once the sync has succeeded */
	applyNoteChanges(): void {
		// If the PartInstance was removed, then so are its notes
		if (this.#partInstance) {
			for (const applyChange of this.#pendingNoteChanges) applyChange()
		}
		this.#pendingNoteChanges.length = 0
	}
	#getNotesPartInstance(): ReadonlyDeep<DBPartInstance> {
		if (!this.#partInstance) throw new Error('PartInstance has been removed')
		return this.#partInstance.partInstance
	}

	getTimer(index: RundownTTimerIndex): IPlaylistTTimer {
		return this.#tTimersService.getTimer(index)
	}
	clearAllTimers(): void {
		this.#tTimersService.clearAllTimers()
	}

	syncPieceInstance(
		pieceInstanceId: string,
		modifiedPiece?: Omit<IBlueprintPiece, 'lifespan'>
	): IBlueprintPieceInstance {
		const proposedPieceInstance = this.#proposedPieceInstances.get(protectString<PieceInstanceId>(pieceInstanceId))
		if (!proposedPieceInstance) {
			throw new Error(`PieceInstance "${pieceInstanceId}" could not be found`)
		}

		if (!this.#partInstance) throw new Error(`PartInstance has been removed`)

		// filter the submission to the allowed ones
		const piece = modifiedPiece
			? postProcessPieces(
					this.#context,
					[
						{
							...modifiedPiece,
							// Some properties arent allowed to be changed
							lifespan: proposedPieceInstance.piece.lifespan,
						},
					],
					this.showStyleCompound.blueprintId,
					this.#partInstance.partInstance.rundownId,
					this.#partInstance.partInstance.segmentId,
					this.#partInstance.partInstance.part._id,
					this.playStatus === 'current'
				)[0]
			: proposedPieceInstance.piece

		const newPieceInstance: ReadonlyDeep<PieceInstance> = {
			...proposedPieceInstance,
			piece: piece,
		}
		this.#partInstance.mergeOrInsertPieceInstance(newPieceInstance)

		return convertPieceInstanceToBlueprints(newPieceInstance)
	}

	insertPieceInstance(piece0: IBlueprintPiece): IBlueprintPieceInstance {
		const trimmedPiece: IBlueprintPiece = _.pick(piece0, IBlueprintPieceObjectsSampleKeys)

		if (!this.#partInstance) throw new Error(`PartInstance has been removed`)

		const piece = postProcessPieces(
			this.#context,
			[trimmedPiece],
			this.showStyleCompound.blueprintId,
			this.#partInstance.partInstance.rundownId,
			this.#partInstance.partInstance.segmentId,
			this.#partInstance.partInstance.part._id,
			this.playStatus === 'current'
		)[0]

		const newPieceInstance = this.#partInstance.insertPlannedPiece(piece)

		return convertPieceInstanceToBlueprints(newPieceInstance.pieceInstance)
	}
	updatePieceInstance(pieceInstanceId: string, updatedPiece: Partial<IBlueprintPiece>): IBlueprintPieceInstance {
		// filter the submission to the allowed ones
		const trimmedPiece: Partial<OmitId<IBlueprintPiece>> = _.pick(updatedPiece, IBlueprintPieceObjectsSampleKeys)
		if (Object.keys(trimmedPiece).length === 0) {
			throw new Error(`Cannot update PieceInstance "${pieceInstanceId}". Some valid properties must be defined`)
		}
		sanitisePieceBrandingFromBlueprint(
			trimmedPiece,
			this.showStyleCompound.blueprintId,
			`PieceInstance "${pieceInstanceId}"`
		)

		if (!this.#partInstance) throw new Error(`PartInstance has been removed`)

		const pieceInstance = this.#partInstance.getPieceInstance(protectString<PieceInstanceId>(pieceInstanceId))
		if (!pieceInstance) {
			throw new Error(`PieceInstance "${pieceInstanceId}" could not be found`)
		}
		if (pieceInstance.pieceInstance.partInstanceId !== this.#partInstance.partInstance._id) {
			throw new Error(`PieceInstance "${pieceInstanceId}" does not belong to the current PartInstance`)
		}

		let timelineObjectsString: PieceTimelineObjectsBlob | undefined
		if (trimmedPiece.content?.timelineObjects) {
			timelineObjectsString = serializePieceTimelineObjectsBlob(
				postProcessTimelineObjects(
					pieceInstance.pieceInstance.piece._id,
					this.showStyleCompound.blueprintId,
					trimmedPiece.content.timelineObjects
				)
			)
			// This has been processed
			trimmedPiece.content = omit(trimmedPiece.content, 'timelineObjects') as WithTimeline<SomeContent>
		}

		pieceInstance.updatePieceProps(trimmedPiece as any) // TODO: this needs to be more type safe
		if (timelineObjectsString !== undefined) {
			pieceInstance.updatePieceProps({
				timelineObjectsString,
			})
		}

		return convertPieceInstanceToBlueprints(pieceInstance.pieceInstance)
	}
	updatePartInstance(
		updatePart: Partial<IBlueprintMutatablePart>,
		instanceProps: Partial<IBlueprintMutatablePartInstance> = {}
	): IBlueprintPartInstance {
		if (!this.#partInstance) throw new Error(`PartInstance has been removed`)

		// for autoNext, the new expectedDuration cannot be shorter than the time a part has been on-air for
		const expectedDuration = updatePart.expectedDuration ?? this.#partInstance.partInstance.part.expectedDuration
		const autoNext = updatePart.autoNext ?? this.#partInstance.partInstance.part.autoNext
		if (expectedDuration && autoNext) {
			const onAir = this.#partInstance.partInstance.timings?.reportedStartedPlayback
			const minTime = Date.now() - (onAir ?? 0) + EXPECTED_INGEST_TO_PLAYOUT_TIME
			if (onAir && minTime > expectedDuration) {
				updatePart.expectedDuration = minTime
			}
		}

		const playoutUpdatePart = convertPartialBlueprintMutablePartToCore(
			updatePart,
			this.showStyleCompound.blueprintId
		)
		const playoutUpdatePartInstance = convertPartialBlueprintMutatablePartInstanceToCore(
			instanceProps,
			this.showStyleCompound.blueprintId
		)

		const partPropsUpdated = this.#partInstance.updatePartProps(playoutUpdatePart)
		let instancePropsUpdated = false

		if (playoutUpdatePartInstance) {
			instancePropsUpdated = true

			if (this.playStatus === 'next') {
				// Only allow changing the invalidReason for the 'next' PartInstance
				this.#partInstance.setInvalidReason(playoutUpdatePartInstance.invalidReason)
			}
		}

		if (!partPropsUpdated && !instancePropsUpdated) {
			throw new Error(`Cannot update PartInstance. Some valid properties must be defined`)
		}

		return convertPartInstanceToBlueprints(this.#partInstance.partInstance)
	}

	removePartInstance(): void {
		if (this.playStatus !== 'next') throw new Error(`Only the 'next' PartInstance can be removed`)

		this.#partInstance = null
	}

	removePieceInstances(...pieceInstanceIds: string[]): string[] {
		if (!this.#partInstance) throw new Error(`PartInstance has been removed`)

		const rawPieceInstanceIdSet = new Set(protectStringArray(pieceInstanceIds))
		const pieceInstances = this.#partInstance.pieceInstances.filter((p) =>
			rawPieceInstanceIdSet.has(p.pieceInstance._id)
		)

		const pieceInstanceIdsToRemove = pieceInstances.map((p) => p.pieceInstance._id)

		for (const id of pieceInstanceIdsToRemove) {
			this.#partInstance.removePieceInstance(id)
		}

		return unprotectStringArray(pieceInstanceIdsToRemove)
	}

	getCurrentTime(): number {
		return getCurrentTime()
	}
}
