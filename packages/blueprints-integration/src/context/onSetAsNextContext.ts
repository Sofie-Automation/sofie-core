import type {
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
	IShowStyleUserContext,
} from '../index.js'
import type { ITriggerIngestChangeContext } from './executeTsrActionContext.js'
import type { BlueprintQuickLookInfo } from './quickLoopInfo.js'
import type { ReadonlyDeep } from 'type-fest'
import type { ITTimersContext } from './tTimersContext.js'
import type { IBrandingReadMethods } from './brandingContext.js'
import type { IPlayoutUserNotesContext } from './baseContext.js'
import type { IBlueprintNote } from '../lib.js'

/**
 * Context in which 'current' is the part currently on air, and 'next' is the partInstance being set as Next
 * This is similar to `IPartAndPieceActionContext`, but has more limits on what is allowed to be changed.
 * Notes with a `localId` belong to the `next` PartInstance by default
 */
export interface IOnSetAsNextContext
	extends
		IShowStyleUserContext,
		IPlayoutUserNotesContext,
		IEventContext,
		ITriggerIngestChangeContext,
		ITTimersContext,
		IBrandingReadMethods {
	/** Display a note to the user. See `IPlayoutUserNotesContext.notifyUserNote` */
	notifyUserNote(note: IBlueprintNote, part?: 'current' | 'next'): void

	/** Information about the current loop, if there is one */
	readonly quickLoopInfo: BlueprintQuickLookInfo | null

	/** Whether the part being set as next was selected as a result of user's actions */
	readonly manuallySelected: boolean

	/**
	 * Data fetching
	 */
	/** Get a PartInstance which can be modified */
	getPartInstance(part: 'current' | 'next'): Promise<IBlueprintPartInstance | undefined>
	/** Get the PieceInstances for a modifiable PartInstance */
	getPieceInstances(part: 'current' | 'next'): Promise<IBlueprintPieceInstance[]>
	/** Get the resolved PieceInstances for a modifiable PartInstance */
	getResolvedPieceInstances(part: 'current' | 'next'): Promise<IBlueprintResolvedPieceInstance[]>
	/** Get the last active piece on given layer */
	findLastPieceOnLayer(
		sourceLayerId: string | string[],
		options?: {
			excludeCurrentPart?: boolean
			originalOnly?: boolean
			piecePrivateDataFilter?: any // Mongo query against properties inside of piece.privateData
		}
	): Promise<IBlueprintPieceInstance | undefined>
	/** Get the previous scripted piece on a given layer, looking backwards from the current part. */
	findLastScriptedPieceOnLayer(
		sourceLayerId: string | string[],
		options?: {
			excludeCurrentPart?: boolean
			piecePrivateDataFilter?: any
		}
	): Promise<IBlueprintPiece | undefined>
	/** Gets the PartInstance for a PieceInstance retrieved from findLastPieceOnLayer. This primarily allows for accessing metadata of the PartInstance */
	getPartInstanceForPreviousPiece(piece: IBlueprintPieceInstance): Promise<IBlueprintPartInstance>
	/** Gets the Part for a Piece retrieved from findLastScriptedPieceOnLayer. This primarily allows for accessing metadata of the Part */
	getPartForPreviousPiece(piece: IBlueprintPieceDB): Promise<IBlueprintPart | undefined>
	/** Gets the Segment. This primarily allows for accessing metadata */
	getSegment(segment: 'current' | 'next'): Promise<IBlueprintSegmentDB | undefined>

	/** Get a list of the upcoming Parts in the Rundown, in the order that they will be Taken
	 *
	 * @param limit The max number of parts returned. Default is 5.
	 * @returns An array of Parts. If there is no next part, the array will be empty.
	 */
	getUpcomingParts(limit?: number): Promise<ReadonlyDeep<IBlueprintPart[]>>

	/**
	 * Creative actions
	 */
	/** Insert a pieceInstance. Returns id of new PieceInstance. Any timelineObjects will have their ids changed, so are not safe to reference from another piece */
	insertPiece(part: 'next', piece: IBlueprintPiece): Promise<IBlueprintPieceInstance>
	/** Update a piecesInstance */
	updatePieceInstance(pieceInstanceId: string, piece: Partial<IBlueprintPiece>): Promise<IBlueprintPieceInstance>

	/**
	 * Update a partInstance
	 * @param part Which part to update
	 * @param props Properties of the Part itself
	 * @param instanceProps Properties of the PartInstance (runtime state)
	 */
	updatePartInstance(
		part: 'current' | 'next',
		props: Partial<IBlueprintMutatablePart>,
		instanceProps?: Partial<IBlueprintMutatablePartInstance>
	): Promise<IBlueprintPartInstance>

	/**
	 * Destructive actions
	 */
	/** Remove piecesInstances by id. Returns ids of piecesInstances that were removed. */
	removePieceInstances(part: 'current' | 'next', pieceInstanceIds: string[]): Promise<string[]>

	/**
	 * Move the next part through the rundown. Can move by either a number of parts, or segments in either direction.
	 * This will result in the `onSetAsNext` callback being called again following the current call, with the new PartInstance.
	 * Multiple calls of this inside one call to `onSetAsNext` will replace earlier calls.
	 * @returns Whether a new Part was found using the provided offset
	 */
	moveNextPart(partDelta: number, segmentDelta: number, ignoreQuickLoop?: boolean): Promise<boolean>
}
