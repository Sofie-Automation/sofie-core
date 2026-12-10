import { UserError, UserErrorMessage } from '@sofie-automation/corelib/dist/error'
import {
	IActionExecutionContext,
	IDataStoreActionExecutionContext,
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
	StudioRouteSet,
	IBlueprintSegmentDB,
	QueuePartTarget,
	IBlueprintBrandingInfo,
	BrandingChangeTarget,
} from '@sofie-automation/blueprints-integration'
import { PartInstanceId, PeripheralDeviceId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { ReadonlyDeep } from 'type-fest'
import { PlayoutModel } from '../../playout/model/PlayoutModel.js'
import { ContextInfo } from './CommonContext.js'
import { ShowStyleUserContext } from './ShowStyleUserContext.js'
import { WatchedPackagesHelper } from './watchedPackages.js'
import { getCurrentTime } from '../../lib/index.js'
import { JobContext, ProcessedShowStyleCompound } from '../../jobs/index.js'
import { selectNewPartWithOffsets } from '../../playout/moveNextPart.js'
import { ProcessedShowStyleConfig } from '../config.js'
import { DatastorePersistenceMode } from '@sofie-automation/shared-lib/dist/core/model/TimelineDatastore'
import {
	assertValidTimelineDatastoreValue,
	removeTimelineDatastoreValue,
	setTimelineDatastoreValue,
} from '../../playout/datastore.js'
import { executePeripheralDeviceAction, listPlayoutDevices } from '../../peripheralDevice.js'
import {
	ActionPartChange,
	PartAndPieceInstanceActionService,
	QueueablePartAndPieces,
} from './services/PartAndPieceInstanceActionService.js'
import { BlueprintQuickLookInfo, IPlaylistTTimer } from '@sofie-automation/blueprints-integration'
import type { IBlueprintNote } from '@sofie-automation/blueprints-integration'
import { PlayoutPartInstanceNotesHelper } from '../../notifications/partInstanceNotes.js'
import { convertBlueprintNote, hasBlueprintNoteLocalId } from '../../notifications/util.js'
import { setNextPartFromPart } from '../../playout/setNext.js'
import { getOrderedPartsAfterPlayhead } from '../../playout/lookahead/util.js'
import { convertPartToBlueprints, emitIngestOperation, resolveSelectedBranding } from './lib.js'
import { TTimersService } from './services/TTimersService.js'
import type { RundownTTimerIndex } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/TTimers'

export class DatastoreActionExecutionContext
	extends ShowStyleUserContext
	implements IDataStoreActionExecutionContext, IEventContext
{
	protected readonly _context: JobContext

	constructor(
		contextInfo: ContextInfo,
		context: JobContext,
		showStyle: ReadonlyDeep<ProcessedShowStyleCompound>,
		watchedPackages: WatchedPackagesHelper
	) {
		super(contextInfo, context, showStyle, watchedPackages)
		this._context = context
	}

	async setTimelineDatastoreValue(key: string, value: unknown, mode: DatastorePersistenceMode): Promise<void> {
		await setTimelineDatastoreValue(this._context, key, value, mode)
	}

	async removeTimelineDatastoreValue(key: string): Promise<void> {
		await removeTimelineDatastoreValue(this._context, key)
	}

	getCurrentTime(): number {
		return getCurrentTime()
	}
}

/** Actions */
export class ActionExecutionContext extends ShowStyleUserContext implements IActionExecutionContext, IEventContext {
	readonly #tTimersService: TTimersService
	readonly #notesHelper: PlayoutPartInstanceNotesHelper

	/**
	 * Whether the blueprints requested a take to be performed at the end of this action
	 * */
	public takeAfterExecute = false
	/**
	 * Whether the blueprints performed an action that explicitly requires the timeline to be regenerated
	 * This isn't the only indicator that it should be regenerated
	 */
	public forceRegenerateTimeline = false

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

	public get queuedPartInstanceId(): PartInstanceId | undefined {
		return this.partAndPieceInstanceService.queuedPartInstanceId
	}

	constructor(
		contextInfo: ContextInfo,
		private readonly _context: JobContext,
		private readonly _playoutModel: PlayoutModel,
		showStyle: ReadonlyDeep<ProcessedShowStyleCompound>,
		_showStyleBlueprintConfig: ProcessedShowStyleConfig,
		watchedPackages: WatchedPackagesHelper,
		private readonly partAndPieceInstanceService: PartAndPieceInstanceActionService
	) {
		super(contextInfo, _context, showStyle, watchedPackages)
		this.#tTimersService = TTimersService.withPlayoutModel(_playoutModel, _context)
		this.#notesHelper = new PlayoutPartInstanceNotesHelper(_playoutModel, showStyle.blueprintId, 'currentOrNext')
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

	async queuePart(
		rawPart: IBlueprintPart,
		rawPieces: IBlueprintPiece[],
		target?: QueuePartTarget
	): Promise<IBlueprintPartInstance> {
		return this.partAndPieceInstanceService.queuePart(rawPart, rawPieces, target)
	}

	/**
	 * If the target is invalid, prepareQueueablePartAndPieces throws synchronously.
	 * When called during executeAction, the error fails the action before any take occurs.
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

	async moveNextPart(partDelta: number, segmentDelta: number, ignoreQuickloop?: boolean): Promise<boolean> {
		const selectedPart = selectNewPartWithOffsets(
			this._context,
			this._playoutModel,
			partDelta,
			segmentDelta,
			ignoreQuickloop
		)
		if (selectedPart) {
			await setNextPartFromPart(this._context, this._playoutModel, selectedPart, true)
			return true
		}
		return false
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

	async takeAfterExecuteAction(take: boolean): Promise<boolean> {
		this.takeAfterExecute = take

		return this.takeAfterExecute
	}

	async blockTakeUntil(time: Time | null): Promise<void> {
		if (time !== null && (time < getCurrentTime() || typeof time !== 'number'))
			throw new Error('Cannot block taking out of the current part, to a time in the past')

		const partInstance = this._playoutModel.currentPartInstance
		if (!partInstance) {
			throw new Error('Cannot block take when there is no part playing')
		}

		partInstance.blockTakeUntil(time)
	}

	async listRouteSets(): Promise<Record<string, StudioRouteSet>> {
		// Discard ReadonlyDeep wrapper
		return this._context.studio.routeSets as Record<string, StudioRouteSet>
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

	async setBranding(target: BrandingChangeTarget, brandingId: string | null): Promise<void> {
		// These are mistakes in the blueprint or its config, not a fault in the server
		if (target !== 'current' && target !== 'next' && target !== 'both') {
			const message = `Branding target "${target}" is not valid`
			throw UserError.from(new Error(message), UserErrorMessage.ValidationFailed, { message }, 400)
		}
		if (
			brandingId !== null &&
			(typeof brandingId !== 'string' || !Object.hasOwn(this.showStyleCompound.branding, brandingId))
		) {
			const message = `Branding "${brandingId}" does not exist in the ShowStyle`
			throw UserError.from(new Error(message), UserErrorMessage.ValidationFailed, { message }, 400)
		}

		this._playoutModel.setBranding(target, brandingId)

		// The Branding may be used when generating the timeline
		this.forceRegenerateTimeline = true
	}

	async switchRouteSet(routeSetId: string, state: boolean | 'toggle'): Promise<void> {
		const affectsTimeline = this._playoutModel.switchRouteSet(routeSetId, state)
		this.forceRegenerateTimeline = this.forceRegenerateTimeline || affectsTimeline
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

	async setTimelineDatastoreValue(key: string, value: unknown, mode: DatastorePersistenceMode): Promise<void> {
		// Check now, so that the blueprint gets the error instead of it being thrown after the save
		assertValidTimelineDatastoreValue(key, value)

		this._playoutModel.deferAfterSave(async () => {
			await setTimelineDatastoreValue(this._context, key, value, mode)
		})
	}

	async removeTimelineDatastoreValue(key: string): Promise<void> {
		this._playoutModel.deferAfterSave(async () => {
			await removeTimelineDatastoreValue(this._context, key)
		})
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
