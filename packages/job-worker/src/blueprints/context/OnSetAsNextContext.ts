import { JobContext, ProcessedShowStyleCompound } from '../../jobs/index.js'
import { ContextInfo } from './CommonContext.js'
import { ShowStyleUserContext } from './ShowStyleUserContext.js'
import {
	IBlueprintMutatablePart,
	IBlueprintMutatablePartInstance,
	IBlueprintPart,
	IBlueprintPartInstance,
	IBlueprintPiece,
	IBlueprintPieceDB,
	IBlueprintPieceInstance,
	IBlueprintResolvedPieceInstance,
	IBlueprintSegmentDB,
	IEventContext,
	IOnSetAsNextContext,
	IBlueprintBrandingInfo,
} from '@sofie-automation/blueprints-integration'
import {
	ActionPartChange,
	IPartAndPieceInstanceActionContext,
	PartAndPieceInstanceActionService,
} from './services/PartAndPieceInstanceActionService.js'
import { WatchedPackagesHelper } from './watchedPackages.js'
import { PlayoutModel } from '../../playout/model/PlayoutModel.js'
import type { ReadonlyDeep } from 'type-fest'
import { getCurrentTime } from '../../lib/index.js'
import type { BlueprintQuickLookInfo, IPlaylistTTimer } from '@sofie-automation/blueprints-integration'
import { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import { selectNewPartWithOffsets } from '../../playout/moveNextPart.js'
import { getOrderedPartsAfterPlayhead } from '../../playout/lookahead/util.js'
import { convertPartToBlueprints, emitIngestOperation, resolveSelectedBranding } from './lib.js'
import { TTimersService } from './services/TTimersService.js'
import type { RundownTTimerIndex } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/TTimers'
import type { IBlueprintNote } from '@sofie-automation/blueprints-integration'
import { PlayoutPartInstanceNotesHelper } from '../../notifications/partInstanceNotes.js'
import { convertBlueprintNote, hasBlueprintNoteLocalId } from '../../notifications/util.js'

export class OnSetAsNextContext
	extends ShowStyleUserContext
	implements IOnSetAsNextContext, IEventContext, IPartAndPieceInstanceActionContext
{
	readonly #tTimersService: TTimersService
	readonly #notesHelper: PlayoutPartInstanceNotesHelper

	public pendingMoveNextPart: { selectedPart: ReadonlyDeep<DBPart> | null } | undefined = undefined

	constructor(
		contextInfo: ContextInfo,
		context: JobContext,
		private playoutModel: PlayoutModel,
		showStyle: ReadonlyDeep<ProcessedShowStyleCompound>,
		watchedPackages: WatchedPackagesHelper,
		private partAndPieceInstanceService: PartAndPieceInstanceActionService,
		public readonly manuallySelected: boolean
	) {
		super(contextInfo, context, showStyle, watchedPackages)
		this.#tTimersService = TTimersService.withPlayoutModel(playoutModel, context)
		this.#notesHelper = new PlayoutPartInstanceNotesHelper(playoutModel, showStyle.blueprintId, 'next')
	}

	notifyUserNote(note: IBlueprintNote, part?: 'current' | 'next'): void {
		if (!hasBlueprintNoteLocalId(note)) {
			super.notifyUserNote(note)
		} else {
			this.#notesHelper.setNote(convertBlueprintNote(note), part)
		}
	}
	suppressUserNote(localId: string, part?: 'current' | 'next'): void {
		this.#notesHelper.suppressNote(localId, part)
	}
	removeUserNote(localId: string, part?: 'current' | 'next'): void {
		this.#notesHelper.removeNote(localId, part)
	}

	public get quickLoopInfo(): BlueprintQuickLookInfo | null {
		return this.partAndPieceInstanceService.quickLoopInfo
	}

	getCurrentBranding(): ReadonlyDeep<IBlueprintBrandingInfo> | null {
		return resolveSelectedBranding(
			this.showStyleCompound,
			this.playoutModel.currentPartInstance?.partInstance.brandingId
		)
	}

	getNextBranding(): ReadonlyDeep<IBlueprintBrandingInfo> | null {
		return resolveSelectedBranding(
			this.showStyleCompound,
			this.playoutModel.nextPartInstance?.partInstance.brandingId
		)
	}

	public get isRehearsal(): boolean {
		return this.playoutModel.playlist.rehearsal ?? false
	}

	public get nextPartState(): ActionPartChange {
		return this.partAndPieceInstanceService.nextPartState
	}

	public get currentPartState(): ActionPartChange {
		return this.partAndPieceInstanceService.nextPartState
	}

	async getUpcomingParts(limit: number = 5): Promise<ReadonlyDeep<IBlueprintPart[]>> {
		return getOrderedPartsAfterPlayhead(this.jobContext, this.playoutModel, limit).map(convertPartToBlueprints)
	}

	async getPartInstance(part: 'current' | 'next'): Promise<IBlueprintPartInstance<unknown> | undefined> {
		return this.partAndPieceInstanceService.getPartInstance(part)
	}

	async getPieceInstances(part: 'current' | 'next'): Promise<IBlueprintPieceInstance<unknown>[]> {
		return this.partAndPieceInstanceService.getPieceInstances(part)
	}

	async getResolvedPieceInstances(part: 'current' | 'next'): Promise<IBlueprintResolvedPieceInstance<unknown>[]> {
		return this.partAndPieceInstanceService.getResolvedPieceInstances(part)
	}

	async getSegment(segment: 'current' | 'next'): Promise<IBlueprintSegmentDB | undefined> {
		return this.partAndPieceInstanceService.getSegment(segment)
	}

	async findLastPieceOnLayer(
		sourceLayerId0: string | string[],
		options?: {
			excludeCurrentPart?: boolean
			originalOnly?: boolean
			piecePrivateDataFilter?: any
		}
	): Promise<IBlueprintPieceInstance | undefined> {
		return this.partAndPieceInstanceService.findLastPieceOnLayer(sourceLayerId0, options)
	}

	async findLastScriptedPieceOnLayer(
		sourceLayerId0: string | string[],
		options?: {
			excludeCurrentPart?: boolean
			piecePrivateDataFilter?: any
		}
	): Promise<IBlueprintPieceDB | undefined> {
		return this.partAndPieceInstanceService.findLastScriptedPieceOnLayer(sourceLayerId0, options)
	}

	async getPartInstanceForPreviousPiece(piece: IBlueprintPieceInstance): Promise<IBlueprintPartInstance> {
		return this.partAndPieceInstanceService.getPartInstanceForPreviousPiece(piece)
	}

	async getPartForPreviousPiece(piece: Partial<Pick<IBlueprintPieceDB, '_id'>>): Promise<IBlueprintPart | undefined> {
		return this.partAndPieceInstanceService.getPartForPreviousPiece(piece)
	}

	async insertPiece(_part: 'next', piece: IBlueprintPiece<unknown>): Promise<IBlueprintPieceInstance<unknown>> {
		return this.partAndPieceInstanceService.insertPiece('next', piece)
	}

	async updatePieceInstance(
		pieceInstanceId: string,
		piece: Partial<IBlueprintPiece<unknown>>
	): Promise<IBlueprintPieceInstance<unknown>> {
		return this.partAndPieceInstanceService.updatePieceInstance(pieceInstanceId, piece)
	}

	async updatePartInstance(
		part: 'current' | 'next',
		props: Partial<IBlueprintMutatablePart<unknown>>,
		instanceProps: Partial<IBlueprintMutatablePartInstance> = {}
	): Promise<IBlueprintPartInstance<unknown>> {
		return this.partAndPieceInstanceService.updatePartInstance(part, props, instanceProps)
	}

	async removePieceInstances(part: 'current' | 'next', pieceInstanceIds: string[]): Promise<string[]> {
		return this.partAndPieceInstanceService.removePieceInstances(part, pieceInstanceIds)
	}

	async moveNextPart(partDelta: number, segmentDelta: number, ignoreQuickLoop?: boolean): Promise<boolean> {
		if (typeof partDelta !== 'number') throw new Error('partDelta must be a number')
		if (typeof segmentDelta !== 'number') throw new Error('segmentDelta must be a number')

		// Values of 0 mean discard the pending change
		if (partDelta === 0 && segmentDelta === 0) {
			this.pendingMoveNextPart = undefined
			return true
		}

		this.pendingMoveNextPart = {
			selectedPart: selectNewPartWithOffsets(
				this.jobContext,
				this.playoutModel,
				partDelta,
				segmentDelta,
				ignoreQuickLoop
			),
		}

		return !!this.pendingMoveNextPart.selectedPart
	}

	async emitIngestOperation(operation: unknown): Promise<void> {
		await emitIngestOperation(this.jobContext, this.playoutModel, operation)
	}

	getCurrentTime(): number {
		return getCurrentTime()
	}

	getTimer(index: RundownTTimerIndex): IPlaylistTTimer {
		return this.#tTimersService.getTimer(index)
	}
	clearAllTimers(): void {
		this.#tTimersService.clearAllTimers()
	}
}
