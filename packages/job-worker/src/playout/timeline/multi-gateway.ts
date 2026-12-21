import {
	type IBlueprintPartOutTransition,
	IBlueprintPieceType,
	type Time,
} from '@sofie-automation/blueprints-integration'
import type { PieceInstanceInfiniteId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { TimelineObjRundown } from '@sofie-automation/corelib/dist/dataModel/Timeline'
import { assertNever, normalizeArray } from '@sofie-automation/corelib/dist/lib'
import type { PieceTimelineMetadata } from './pieceGroup.js'
import { logger } from '../../logging.js'
import type { PlayoutModel } from '../model/PlayoutModel.js'
import { type RundownTimelineTimingContext, getInfinitePartGroupId } from './rundown.js'
import type { PlayoutPartInstanceModel } from '../model/PlayoutPartInstanceModel.js'
import type { PlayoutPieceInstanceModel } from '../model/PlayoutPieceInstanceModel.js'
import { getPieceControlObjectId } from '@sofie-automation/corelib/dist/playout/ids'
import { isOutTransitionPieceType, type PartCalculatedTimings } from '@sofie-automation/corelib/dist/playout/timings'
import { getOutTransitionPiecePlacement } from './part.js'
import type { ReadonlyDeep } from 'type-fest'

/**
 * We want it to be possible to generate a timeline without it containing any `start: 'now'`.
 * This is challenging to do while we are generating it, as the generation will take an unpredictable amount of time.
 * There are some db calls, and a call into the blueprint for `onTimelineGenerate`
 * Instead, this fixes up the timeline after we have finished generating it
 * This does introduce a risk of error when changes are made to how we generate the timeline, but that risk should be small.
 */
export function deNowifyMultiGatewayTimeline(
	playoutModel: PlayoutModel,
	timelineObjs: TimelineObjRundown[],
	timingContext: RundownTimelineTimingContext | undefined
): void {
	if (!timingContext) return

	const timelineObjsMap = normalizeArray(timelineObjs, 'id')

	const targetNowTime = playoutModel.getNowInPlayout()

	logger.info(`deNowifyMultiGatewayTimeline: ${targetNowTime}`)

	// Replace `start: 'now'` in currentPartInstance on timeline
	const currentPartInstance = playoutModel.currentPartInstance
	if (!currentPartInstance) return

	const partGroupTimings = updatePartInstancePlannedTimes(
		targetNowTime,
		timingContext,
		playoutModel.previousPartInstance,
		currentPartInstance,
		playoutModel.nextPartInstance
	)

	const { objectsNotDeNowified } = deNowifyCurrentPieces(
		targetNowTime,
		timingContext,
		currentPartInstance,
		partGroupTimings.currentStartTime,
		timelineObjsMap
	)

	updatePlannedTimingsForPieceInstances(
		playoutModel,
		currentPartInstance,
		partGroupTimings,
		timingContext,
		timelineObjsMap
	)

	// Because updatePlannedTimingsForPieceInstances changes start times of infinites, we can now run deNowifyInfinites()
	deNowifyInfinites(targetNowTime, objectsNotDeNowified, timelineObjsMap)

	for (const obj of timelineObjs) {
		if (!Array.isArray(obj.enable) && obj.enable.start === 'now') {
			logger.error(`deNowifyMultiGatewayTimeline: "${obj.id}" still set to 'now'`)
		}
	}
}

interface PartGroupTimings {
	previousEndTime: number | undefined
	currentStartTime: number
	currentEndTime: number | undefined
	nextStartTime: number | undefined
}

/**
 * Update the `plannedStartedPlayback` and `plannedStoppedPlayback` for the PartInstances on the timeline,
 * returning the chosen start times for each PartInstance
 */
function updatePartInstancePlannedTimes(
	targetNowTime: number,
	timingContext: RundownTimelineTimingContext,
	previousPartInstance: PlayoutPartInstanceModel | null,
	currentPartInstance: PlayoutPartInstanceModel,
	nextPartInstance: PlayoutPartInstanceModel | null
): PartGroupTimings {
	let currentPartGroupStartTime: number
	if (!currentPartInstance.partInstance.timings?.plannedStartedPlayback) {
		// Looks like the part is just being taken
		currentPartInstance.setPlannedStartedPlayback(targetNowTime)

		// Reflect this in the timeline
		timingContext.currentPartGroup.enable.start = targetNowTime
		currentPartGroupStartTime = targetNowTime
	} else {
		currentPartGroupStartTime = currentPartInstance.partInstance.timings.plannedStartedPlayback
	}

	// Also mark the previous as ended
	let previousPartEndTime: number | undefined
	if (previousPartInstance) {
		previousPartEndTime = currentPartGroupStartTime + (timingContext.previousPartOverlap ?? 0)
		previousPartInstance.setPlannedStoppedPlayback(previousPartEndTime)
	}

	const currentPartGroupEndTime = timingContext.currentPartDuration
		? currentPartGroupStartTime + timingContext.currentPartDuration
		: undefined

	let nextPartGroupStartTime: number | undefined
	if (nextPartInstance && timingContext.nextPartGroup && currentPartGroupEndTime) {
		// Auto-next has been setup, make sure the start of the nexted group is planned and correct

		// Calculate the new start time for the auto-nexted group
		nextPartGroupStartTime = currentPartGroupEndTime - (timingContext.nextPartOverlap ?? 0)

		timingContext.nextPartGroup.enable.start = nextPartGroupStartTime

		nextPartInstance.setPlannedStartedPlayback(nextPartGroupStartTime)
	} else if (nextPartInstance) {
		// Make sure the next partInstance doesnt have a start time
		nextPartInstance.setPlannedStartedPlayback(undefined)
	}

	return {
		previousEndTime: previousPartEndTime,
		currentStartTime: currentPartGroupStartTime,
		currentEndTime: currentPartGroupEndTime,
		nextStartTime: nextPartGroupStartTime,
	}
}

/**
 * Replace the `now` time in any timeline objects in freshly-placed infinites.
 *
 * This is effectively only needed when a new item has been placed on the timeline just now and changes made by
 * `updatePlannedTimingsForPieceInstances` haven't been taken into account when generating the timeline. On the next
 * regeneration, items will already use the timestamps persited by `updatePlannedTimingsForPieceInstances` and will not
 * be included in `infiniteObjs`.
 */
export function deNowifyInfinites(
	targetNowTime: number,
	/** A list of objects that need to be updated */
	infiniteObjs: TimelineObjRundown[],
	timelineObjsMap: Record<string, TimelineObjRundown>
): void {
	/**
	 * Recursively look up the absolute starttime of a timeline object
	 * taking into account its parent's times.
	 * Note: This only supports timeline objects that have absolute enable.start times.
	 */
	const getStartTime = (obj: TimelineObjRundown): number | undefined => {
		if (Array.isArray(obj.enable)) return undefined

		const myStartTime = typeof obj.enable.start === 'number' ? obj.enable.start : undefined

		if (!obj.inGroup) return myStartTime

		if (myStartTime === undefined) return undefined

		const parentObject = timelineObjsMap[obj.inGroup]
		if (!parentObject) return undefined

		const parentStartTime = getStartTime(parentObject)
		if (parentStartTime === undefined) return undefined

		return parentStartTime + myStartTime
	}

	for (const obj of infiniteObjs) {
		if (Array.isArray(obj.enable) || obj.enable.start !== 'now') continue

		if (!obj.inGroup) {
			obj.enable = { ...obj.enable, start: targetNowTime }
			continue
		}

		const parentObject = timelineObjsMap[obj.inGroup]
		if (!parentObject) {
			logger.error(`deNowifyInfinites: Parent obj "${obj.inGroup}" not found of object "${obj.id}"`)
			continue
		}

		const parentStartTime = getStartTime(parentObject)
		if (parentStartTime === undefined) {
			logger.error(
				`deNowifyInfinites: Unable to derive an absolute start time of parent "${obj.inGroup}" for object "${obj.id}"`
			)
			continue
		}

		obj.enable = { ...obj.enable, start: targetNowTime - parentStartTime }
		logger.silly(
			`deNowifyInfinites: Setting "${obj.id}" enable.start = ${JSON.stringify(obj.enable.start)}, ${targetNowTime} ${parentStartTime} parentObject: "${parentObject.id}"`
		)
	}
}
/**
 * Replace the `now` time in any Pieces on the timeline from the current Part with concrete start times
 * @returns a list of object that couldn't be updated at this time.
 */
function deNowifyCurrentPieces(
	targetNowTime: number,
	timingContext: RundownTimelineTimingContext,
	currentPartInstance: PlayoutPartInstanceModel,
	currentPartGroupStartTime: number,
	timelineObjsMap: Record<string, TimelineObjRundown>
): { objectsNotDeNowified: TimelineObjRundown[] } {
	const objectsNotDeNowified: TimelineObjRundown[] = []
	// The relative time for 'now' to be resolved to, inside of the part group
	const nowInPart = targetNowTime - currentPartGroupStartTime
	const nowInPartWithoutPreroll = nowInPart - (currentPartInstance.partInstance.partPlayoutTimings?.toPartDelay ?? 0)

	// Ensure any pieces in the currentPartInstance have their now replaced
	for (const pieceInstance of currentPartInstance.pieceInstances) {
		if (pieceInstance.pieceInstance.piece.enable.start === 'now') {
			pieceInstance.updatePieceProps({
				enable: {
					...pieceInstance.pieceInstance.piece.enable,
					start: nowInPartWithoutPreroll,
				},
			})
		}
	}

	// Pieces without concrete times will add some special 'now' objects to the timeline that they can reference
	// Make sure that the all have concrete times attached
	for (const obj of Object.values<TimelineObjRundown>(timelineObjsMap)) {
		const objMetadata = obj.metaData as Partial<PieceTimelineMetadata> | undefined
		if (objMetadata?.isPieceTimeline && !Array.isArray(obj.enable) && obj.enable.start === 'now') {
			if (obj.inGroup === timingContext.currentPartGroup.id) {
				obj.enable = { ...obj.enable, start: nowInPart }
			} else if (!obj.inGroup) {
				obj.enable = { ...obj.enable, start: targetNowTime }
			} else {
				objectsNotDeNowified.push(obj)
			}
		}
	}

	return { objectsNotDeNowified }
}

function updatePlannedTimingsForPieceInstances(
	playoutModel: PlayoutModel,
	currentPartInstance: PlayoutPartInstanceModel,
	partGroupTimings: PartGroupTimings,
	timingContext: RundownTimelineTimingContext,
	timelineObjsMap: Record<string, TimelineObjRundown>
) {
	const existingInfiniteTimings = new Map<PieceInstanceInfiniteId, Time>()
	const previousPartInstance = playoutModel.previousPartInstance
	if (previousPartInstance) {
		const pieceInstances = previousPartInstance.pieceInstances
		for (const pieceInstance of pieceInstances) {
			// Track the timings for the infinites
			const plannedStartedPlayback = pieceInstance.pieceInstance.plannedStartedPlayback
			if (pieceInstance.pieceInstance.infinite && plannedStartedPlayback) {
				existingInfiniteTimings.set(
					pieceInstance.pieceInstance.infinite.infiniteInstanceId,
					plannedStartedPlayback
				)
			}

			// The out transition pieces can only be timed once the PartInstance has been taken out of
			if (isOutTransitionPieceType(pieceInstance.pieceInstance.piece.pieceType)) {
				setPlannedTimingsOnOutTransitionPiece(
					pieceInstance,
					partGroupTimings.previousEndTime,
					partGroupTimings.currentStartTime,
					partGroupTimings.currentEndTime,
					{
						partTimings: previousPartInstance.partInstance.partPlayoutTimings,
						nextPartTimings: currentPartInstance.partInstance.partPlayoutTimings,
						outTransition: previousPartInstance.partInstance.part.outTransition,
					}
				)
			}
		}

		finalizeOutTransitionPiecesInPreviousPart(
			playoutModel.previousPartInstances[1],
			previousPartInstance,
			partGroupTimings.previousEndTime
		)
	}

	// Ensure any pieces have up to date timings
	for (const pieceInstance of currentPartInstance.pieceInstances) {
		setPlannedTimingsOnPieceInstance(
			pieceInstance,
			partGroupTimings.currentStartTime,
			partGroupTimings.currentEndTime,
			partGroupTimings.nextStartTime,
			{
				partTimings: currentPartInstance.partInstance.partPlayoutTimings,
				nextPartTimings: timingContext.nextPartTimings,
				outTransition: currentPartInstance.partInstance.part.outTransition,
			}
		)
		preserveOrTrackInfiniteTimings(existingInfiniteTimings, timelineObjsMap, pieceInstance)
	}

	const nextPartInstance = playoutModel.nextPartInstance
	if (nextPartInstance && partGroupTimings.nextStartTime) {
		const nextPartGroupStartTime0 = partGroupTimings.nextStartTime
		for (const pieceInstance of nextPartInstance.pieceInstances) {
			setPlannedTimingsOnPieceInstance(pieceInstance, nextPartGroupStartTime0, undefined, undefined, {
				partTimings: timingContext.nextPartTimings,
				nextPartTimings: undefined,
				outTransition: nextPartInstance.partInstance.part.outTransition,
			})
			preserveOrTrackInfiniteTimings(existingInfiniteTimings, timelineObjsMap, pieceInstance)
		}
	}
}

interface PartTransitionTimingsInfo {
	/** Timings of the transition into the PartInstance */
	partTimings: PartCalculatedTimings | undefined
	/** Timings of the transition out of the PartInstance */
	nextPartTimings: PartCalculatedTimings | undefined
	/** The outTransition of the PartInstance */
	outTransition: ReadonlyDeep<IBlueprintPartOutTransition> | undefined
}

function setPlannedTimingsOnPieceInstance(
	pieceInstance: PlayoutPieceInstanceModel,
	partPlannedStart: Time,
	partPlannedEnd: Time | undefined,
	nextPartPlannedStart: Time | undefined,
	transitionInfo: PartTransitionTimingsInfo
): void {
	if (
		pieceInstance.pieceInstance.infinite &&
		pieceInstance.pieceInstance.infinite.infiniteInstanceIndex > 0 &&
		pieceInstance.pieceInstance.plannedStartedPlayback
	) {
		// If not the start of an infinite chain, then the plannedStartedPlayback flows differently
		return
	}

	switch (pieceInstance.pieceInstance.piece.pieceType) {
		case IBlueprintPieceType.InTransition:
			setPlannedTimingsOnInTransitionPiece(pieceInstance, partPlannedStart, partPlannedEnd, transitionInfo)
			return
		case IBlueprintPieceType.OutTransition:
		case IBlueprintPieceType.AutoNextOutTransition:
			// The end of the next PartInstance is not known yet
			setPlannedTimingsOnOutTransitionPiece(
				pieceInstance,
				partPlannedEnd,
				nextPartPlannedStart,
				undefined,
				transitionInfo
			)
			return
		case IBlueprintPieceType.Normal:
			break
		default:
			assertNever(pieceInstance.pieceInstance.piece.pieceType)
			break
	}

	if (typeof pieceInstance.pieceInstance.piece.enable.start === 'number') {
		const plannedStart =
			(pieceInstance.pieceInstance.piece.enable.isAbsolute ? 0 : partPlannedStart) +
			pieceInstance.pieceInstance.piece.enable.start
		pieceInstance.setPlannedStartedPlayback(plannedStart)

		const userDurationEnd =
			pieceInstance.pieceInstance.userDuration && 'endRelativeToPart' in pieceInstance.pieceInstance.userDuration
				? partPlannedStart + pieceInstance.pieceInstance.userDuration.endRelativeToPart
				: null

		let plannedEnd: number | undefined = userDurationEnd ?? undefined
		if (plannedEnd === undefined) {
			if (pieceInstance.pieceInstance.piece.enable.duration !== undefined) {
				plannedEnd = plannedStart + pieceInstance.pieceInstance.piece.enable.duration
			} else if (!pieceInstance.pieceInstance.piece.enable.isAbsolute) {
				plannedEnd = partPlannedEnd
			}
		}

		pieceInstance.setPlannedStoppedPlayback(plannedEnd)
	}
}

/**
 * InTransition pieces are timed relative to the start of the inTransition
 */
function setPlannedTimingsOnInTransitionPiece(
	pieceInstance: PlayoutPieceInstanceModel,
	partPlannedStart: Time,
	partPlannedEnd: Time | undefined,
	transitionInfo: PartTransitionTimingsInfo
): void {
	const inTransitionStart = transitionInfo.partTimings?.inTransitionStart
	if (typeof inTransitionStart !== 'number') {
		// The inTransition is not being played
		pieceInstance.setPlannedStartedPlayback(undefined)
		return
	}

	const piece = pieceInstance.pieceInstance.piece
	const startOffset = typeof piece.enable.start === 'number' ? piece.enable.start : 0

	const plannedStart = partPlannedStart + inTransitionStart + startOffset
	pieceInstance.setPlannedStartedPlayback(plannedStart)
	pieceInstance.setPlannedStoppedPlayback(
		piece.enable.duration !== undefined ? plannedStart + piece.enable.duration : partPlannedEnd
	)
}

/**
 * Out transition pieces are timed relative to their transition, so can only be timed once that is known:
 * an additive transition relative to the end of their own PartInstance, the others relative to the start of the
 * PartInstance being transitioned into
 */
function setPlannedTimingsOnOutTransitionPiece(
	pieceInstance: PlayoutPieceInstanceModel,
	partPlannedEnd: Time | undefined,
	nextPartPlannedStart: Time | undefined,
	nextPartPlannedEnd: Time | undefined,
	transitionInfo: PartTransitionTimingsInfo
): void {
	const placement = transitionInfo.partTimings
		? getOutTransitionPiecePlacement(
				transitionInfo.partTimings,
				transitionInfo.nextPartTimings,
				transitionInfo.outTransition,
				pieceInstance.pieceInstance.piece
			)
		: undefined

	if (placement?.inNextPart) {
		if (nextPartPlannedStart === undefined) {
			// Not known yet
			pieceInstance.setPlannedStartedPlayback(undefined)
			return
		}

		// The piece is placed in the next PartInstance, so is stopped by the end of that
		const plannedStart = nextPartPlannedStart + placement.startInNextPart
		pieceInstance.setPlannedStartedPlayback(plannedStart)
		pieceInstance.setPlannedStoppedPlayback(
			placement.duration !== undefined
				? Math.min(plannedStart + placement.duration, nextPartPlannedEnd ?? Infinity)
				: nextPartPlannedEnd
		)
	} else if (placement && partPlannedEnd !== undefined) {
		// The piece is stopped by the end of its PartInstance
		pieceInstance.setPlannedStartedPlayback(partPlannedEnd - placement.offsetFromPartEnd)
		pieceInstance.setPlannedStoppedPlayback(partPlannedEnd)
	} else {
		// Not known yet, or not being played
		pieceInstance.setPlannedStartedPlayback(undefined)
	}
}

/**
 * The out transition pieces of an exclusive transition are placed in the PartInstance being transitioned into, so are
 * stopped when that ends. Once that PartInstance has been taken out of its end is known, so any of these pieces which
 * are still unbounded can be given a planned stop
 * @param partInstance The PartInstance the out transition pieces belong to
 * @param nextPartInstance The PartInstance the out transition pieces were placed in
 * @param nextPartPlannedEnd The planned end of `nextPartInstance`
 */
function finalizeOutTransitionPiecesInPreviousPart(
	partInstance: PlayoutPartInstanceModel | undefined,
	nextPartInstance: PlayoutPartInstanceModel,
	nextPartPlannedEnd: Time | undefined
): void {
	if (!partInstance || nextPartPlannedEnd === undefined) return

	const partTimings = partInstance.partInstance.partPlayoutTimings
	if (!partTimings) return

	for (const pieceInstance of partInstance.pieceInstances) {
		if (!isOutTransitionPieceType(pieceInstance.pieceInstance.piece.pieceType)) continue
		if (pieceInstance.pieceInstance.plannedStartedPlayback === undefined) continue

		const placement = getOutTransitionPiecePlacement(
			partTimings,
			nextPartInstance.partInstance.partPlayoutTimings,
			partInstance.partInstance.part.outTransition,
			pieceInstance.pieceInstance.piece
		)
		if (!placement?.inNextPart) continue

		// Preserve an earlier end from the duration of the piece
		const plannedStoppedPlayback = pieceInstance.pieceInstance.plannedStoppedPlayback
		pieceInstance.setPlannedStoppedPlayback(
			plannedStoppedPlayback !== undefined
				? Math.min(plannedStoppedPlayback, nextPartPlannedEnd)
				: nextPartPlannedEnd
		)
	}
}

function preserveOrTrackInfiniteTimings(
	existingInfiniteTimings: Map<PieceInstanceInfiniteId, Time>,
	timelineObjsMap: Record<string, TimelineObjRundown>,
	pieceInstance: PlayoutPieceInstanceModel
): void {
	if (!pieceInstance.pieceInstance.infinite) return

	const plannedStartedPlayback = existingInfiniteTimings.get(pieceInstance.pieceInstance.infinite.infiniteInstanceId)
	if (plannedStartedPlayback) {
		// Found a value from the previousPartInstance, lets preserve it
		pieceInstance.setPlannedStartedPlayback(plannedStartedPlayback)
	} else {
		const plannedStartedPlayback = pieceInstance.pieceInstance.plannedStartedPlayback
		if (plannedStartedPlayback) {
			existingInfiniteTimings.set(pieceInstance.pieceInstance.infinite.infiniteInstanceId, plannedStartedPlayback)
		}
	}

	// Update the timeline group
	const startedPlayback = plannedStartedPlayback ?? pieceInstance.pieceInstance.plannedStartedPlayback
	if (startedPlayback) {
		const pieceControlObjectId = getPieceControlObjectId(pieceInstance.pieceInstance)
		const pieceControlObj = timelineObjsMap[pieceControlObjectId]

		// this replicates what generateCurrentInfinitePieceObjects() does
		let pieceEnableStartOffset = 0
		if (
			pieceControlObj &&
			!Array.isArray(pieceControlObj.enable) &&
			typeof pieceControlObj.enable?.start === 'number'
		) {
			pieceEnableStartOffset = pieceControlObj.enable.start
		}

		const infinitePartGroupId = getInfinitePartGroupId(pieceInstance.pieceInstance._id)
		const infinitePartGroupObj = timelineObjsMap[infinitePartGroupId]
		if (
			infinitePartGroupObj &&
			!Array.isArray(infinitePartGroupObj.enable) &&
			typeof infinitePartGroupObj.enable.start === 'string'
		) {
			infinitePartGroupObj.enable.start = startedPlayback - pieceEnableStartOffset
		}
	}
}
