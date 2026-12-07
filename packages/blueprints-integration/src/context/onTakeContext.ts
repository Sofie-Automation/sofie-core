import type { IBlueprintPart, IBlueprintPiece, IEventContext, IShowStyleUserContext, Time } from '../index.js'
import type { IPartAndPieceActionContext } from './partsAndPieceActionContext.js'
import type { IExecuteTSRActionsContext, ITriggerIngestChangeContext } from './executeTsrActionContext.js'
import type { ITTimersContext } from './tTimersContext.js'
import type { IBrandingReadMethods } from './brandingContext.js'
import type { IPlayoutUserNotesContext } from './baseContext.js'
import type { IBlueprintNote } from '../lib.js'

/**
 * Context in which 'current' is the partInstance we're leaving, and 'next' is the partInstance we're taking
 * Notes with a `localId` belong to the `next` PartInstance (the one being taken) by default
 */
export interface IOnTakeContext
	extends
		IPartAndPieceActionContext,
		IShowStyleUserContext,
		IPlayoutUserNotesContext,
		IEventContext,
		IExecuteTSRActionsContext,
		ITriggerIngestChangeContext,
		ITTimersContext,
		IBrandingReadMethods {
	/** Display a note to the user. See `IPlayoutUserNotesContext.notifyUserNote` */
	notifyUserNote(note: IBlueprintNote, part?: 'current' | 'next'): void

	/** Inform core that a take out of the taken partinstance should be blocked until the specified time */
	blockTakeUntil(time: Time | null): Promise<void>
	/**
	 * Prevent the take.
	 * All modifications to the pieceInstances and partInstance done through this context will be persisted,
	 * but the next part will not be taken.
	 */
	abortTake(): void
	/**
	 * Insert an adlibbed part into the rundown after the take completes and set it as next.
	 * @param target When omitted, inserts immediately after the taken part.
	 * When provided, inserts relative to the given part or part instance (exactly one of `targetPartId` or `targetPartInstanceId`).
	 * Inserts before the target unless `after` is true.
	 * The target must exist and must not be in an orphaned segment.
	 * The inserted part always becomes next via setNextPart, even when the target is far ahead — intervening scripted parts are skipped.
	 * If the target is invalid, prepareQueueablePartAndPieces throws synchronously; executeOnTakeCallback catches and logs the error,
	 * sets an onTake notification, and continues the take without queuing the part.
	 */
	queuePartAfterTake(part: IBlueprintPart, pieces: IBlueprintPiece[], target?: QueuePartTarget): void
}

/**
 * Insertion point for {@link IPlayoutActionContext.queuePart} and {@link IOnTakeContext.queuePartAfterTake}.
 * Specify exactly one of `targetPartId` or `targetPartInstanceId`.
 * `targetPartId` may be a Part `_id` or `externalId`; Core converts it to `_id` before playout.
 * Inserts before the target unless `after` is true.
 */
export type QueuePartTarget = { after?: boolean } & (QueuePartTargetProps | QueuePartInstanceTargetProps)

interface QueuePartTargetProps {
	/** Part `_id` or `externalId` */
	targetPartId: string
	targetPartInstanceId?: never
}

interface QueuePartInstanceTargetProps {
	targetPartInstanceId: string
	targetPartId?: never
}
