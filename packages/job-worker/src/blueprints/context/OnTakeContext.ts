import {
	IBlueprintMutatablePart,
	IBlueprintMutatablePartInstance,
	IBlueprintPart,
	IBlueprintPartInstance,
	IBlueprintPiece,
	IBlueprintPieceDB,
	IBlueprintPieceInstance,
	IBlueprintResolvedPieceInstance,
	IEventContext,
	OmitId,
	Time,
	TSR,
	IBlueprintPlayoutDevice,
	IOnTakeContext,
	IBlueprintSegmentDB,
	QueuePartTarget,
	IBlueprintBrandingInfo,
	BlueprintQuickLookInfo,
	IPlaylistTTimer,
} from '@sofie-automation/blueprints-integration'
import { PeripheralDeviceId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { ReadonlyDeep } from 'type-fest'
import { PlayoutModel } from '../../playout/model/PlayoutModel.js'
import { ContextInfo } from './CommonContext.js'
import { ShowStyleUserContext } from './ShowStyleUserContext.js'
import { WatchedPackagesHelper } from './watchedPackages.js'
import { getCurrentTime } from '../../lib/index.js'
import { JobContext, ProcessedShowStyleCompound } from '../../jobs/index.js'
import { executePeripheralDeviceAction, listPlayoutDevices } from '../../peripheralDevice.js'
import {
	ActionPartChange,
	PartAndPieceInstanceActionService,
	QueueablePartAndPieces,
} from './services/PartAndPieceInstanceActionService.js'
import { getOrderedPartsAfterPlayhead } from '../../playout/lookahead/util.js'
import { convertPartToBlueprints, emitIngestOperation, resolveSelectedBranding } from './lib.js'
import { TTimersService } from './services/TTimersService.js'
import type { RundownTTimerIndex } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/TTimers'
import type { IBlueprintNote } from '@sofie-automation/blueprints-integration'
import { PlayoutPartInstanceNotesHelper } from '../../notifications/partInstanceNotes.js'
import { convertBlueprintNote, hasBlueprintNoteLocalId } from '../../notifications/util.js'

export class OnTakeContext extends ShowStyleUserContext implements IOnTakeContext, IEventContext {
	readonly #tTimersService: TTimersService
	readonly #notesHelper: PlayoutPartInstanceNotesHelper

	public isTakeAborted: boolean
	public partToQueueAfterTake: QueueablePartAndPieces | undefined

	public get quickLoopInfo(): BlueprintQuickLookInfo | null {
		return this.partAndPieceInstanceService.quickLoopInfo
	}

	public get isRehearsal(): boolean {
		return this._playoutModel.playlist.rehearsal ?? false
	}

	public get currentPartState(): ActionPartChange {
		return this.partAndPieceInstanceService.currentPartState
	}
	public get nextPartState(): ActionPartChange {
		return this.partAndPieceInstanceService.nextPartState
	}

	constructor(
		contextInfo: ContextInfo,
		private readonly _context: JobContext,
		private readonly _playoutModel: PlayoutModel,
		showStyle: ReadonlyDeep<ProcessedShowStyleCompound>,
		watchedPackages: WatchedPackagesHelper,
		private partAndPieceInstanceService: PartAndPieceInstanceActionService
	) {
		super(contextInfo, _context, showStyle, watchedPackages)
		this.isTakeAborted = false
		this.#tTimersService = TTimersService.withPlayoutModel(_playoutModel, _context)
		this.#notesHelper = new PlayoutPartInstanceNotesHelper(_playoutModel, showStyle.blueprintId, 'next')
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

	async getUpcomingParts(limit: number = 5): Promise<ReadonlyDeep<IBlueprintPart[]>> {
		return getOrderedPartsAfterPlayhead(this._context, this._playoutModel, limit).map(convertPartToBlueprints)
	}

	getCurrentBranding(): ReadonlyDeep<IBlueprintBrandingInfo> | null {
		return resolveSelectedBranding(
			this.showStyleCompound,
			this._playoutModel.currentPartInstance?.partInstance.brandingId
		)
	}

	getNextBranding(): ReadonlyDeep<IBlueprintBrandingInfo> | null {
		return resolveSelectedBranding(
			this.showStyleCompound,
			this._playoutModel.nextPartInstance?.partInstance.brandingId
		)
	}

	abortTake(): void {
		this.isTakeAborted = true
	}

	async getPartInstance(part: 'current' | 'next'): Promise<IBlueprintPartInstance | undefined> {
		return this.partAndPieceInstanceService.getPartInstance(part)
	}
	async getPieceInstances(part: 'current' | 'next'): Promise<IBlueprintPieceInstance[]> {
		return this.partAndPieceInstanceService.getPieceInstances(part)
	}
	async getResolvedPieceInstances(part: 'current' | 'next'): Promise<IBlueprintResolvedPieceInstance[]> {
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

	async insertPiece(part: 'current' | 'next', rawPiece: IBlueprintPiece): Promise<IBlueprintPieceInstance> {
		return this.partAndPieceInstanceService.insertPiece(part, rawPiece)
	}
	async updatePieceInstance(
		pieceInstanceId: string,
		piece: Partial<OmitId<IBlueprintPiece>>
	): Promise<IBlueprintPieceInstance> {
		return this.partAndPieceInstanceService.updatePieceInstance(pieceInstanceId, piece)
	}

	async updatePartInstance(
		part: 'current' | 'next',
		props: Partial<IBlueprintMutatablePart>,
		instanceProps: Partial<IBlueprintMutatablePartInstance> = {}
	): Promise<IBlueprintPartInstance> {
		return this.partAndPieceInstanceService.updatePartInstance(part, props, instanceProps)
	}

	async stopPiecesOnLayers(sourceLayerIds: string[], timeOffset?: number): Promise<string[]> {
		return this.partAndPieceInstanceService.stopPiecesOnLayers(sourceLayerIds, timeOffset)
	}
	async stopPieceInstances(pieceInstanceIds: string[], timeOffset?: number): Promise<string[]> {
		return this.partAndPieceInstanceService.stopPieceInstances(pieceInstanceIds, timeOffset)
	}
	async removePieceInstances(part: 'current' | 'next', pieceInstanceIds: string[]): Promise<string[]> {
		return this.partAndPieceInstanceService.removePieceInstances(part, pieceInstanceIds)
	}

	async blockTakeUntil(time: Time | null): Promise<void> {
		if (time !== null && (time < getCurrentTime() || typeof time !== 'number'))
			throw new Error('Cannot block taking out of the current part, to a time in the past')

		const partInstance = this._playoutModel.nextPartInstance
		if (!partInstance) {
			throw new Error('Cannot block take when there is no part playing')
		}

		partInstance.blockTakeUntil(time)
	}

	async hackGetMediaObjectDuration(mediaId: string): Promise<number | undefined> {
		return this.partAndPieceInstanceService.hackGetMediaObjectDuration(mediaId)
	}

	async listPlayoutDevices(): Promise<IBlueprintPlayoutDevice[]> {
		return listPlayoutDevices(this._context, this._playoutModel)
	}

	async executeTSRAction(
		deviceId: PeripheralDeviceId,
		actionId: string,
		payload: Record<string, any>,
		timeoutMs?: number
	): Promise<TSR.ActionExecutionResult> {
		return executePeripheralDeviceAction(this._context, deviceId, timeoutMs ?? null, actionId, payload)
	}

	/**
	 * If the target is invalid, prepareQueueablePartAndPieces throws synchronously; executeOnTakeCallback catches and logs the error,
	 * sets an onTake notification, and continues the take without queuing the part.
	 */
	queuePartAfterTake(rawPart: IBlueprintPart, rawPieces: IBlueprintPiece[], target?: QueuePartTarget): void {
		const currentPartInstance = this._playoutModel.currentPartInstance
		if (!currentPartInstance) {
			throw new Error('Cannot queue part when no current partInstance')
		}

		const destinationPartInstance = target ? currentPartInstance : this._playoutModel.nextPartInstance
		if (!destinationPartInstance) {
			throw new Error('Cannot queue part after take when no next partInstance')
		}

		this.partToQueueAfterTake = this.partAndPieceInstanceService.prepareQueueablePartAndPieces(
			rawPart,
			rawPieces,
			destinationPartInstance,
			target
		)
	}

	async emitIngestOperation(operation: unknown): Promise<void> {
		await emitIngestOperation(this._context, this._playoutModel, operation)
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
