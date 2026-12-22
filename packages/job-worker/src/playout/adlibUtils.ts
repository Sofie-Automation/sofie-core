import type { AdLibPiece } from '@sofie-automation/corelib/dist/dataModel/AdLibPiece'
import type { BucketAdLib } from '@sofie-automation/corelib/dist/dataModel/BucketAdLibPiece'
import type {
	BucketAdLibId,
	PartId,
	PartInstanceId,
	PieceId,
	PieceInstanceId,
	SegmentId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { Piece } from '@sofie-automation/corelib/dist/dataModel/Piece'
import type { PieceInstance } from '@sofie-automation/corelib/dist/dataModel/PieceInstance'
import { assertNever, getRandomId, getRank } from '@sofie-automation/corelib/dist/lib'
import type { MongoQuery } from '@sofie-automation/corelib/dist/mongo'
import { getCurrentTime } from '../lib/index.js'
import type { JobContext } from '../jobs/index.js'
import type { PlayoutModel } from './model/PlayoutModel.js'
import type { PlayoutPartInstanceModel } from './model/PlayoutPartInstanceModel.js'
import {
	fetchPiecesThatMayBeActiveForPart,
	getPieceInstancesForPart,
	syncPlayheadInfinitesForNextPartInstance,
} from './infinites.js'
import { convertAdLibToGenericPiece } from './pieces.js'
import { getResolvedPiecesForCurrentPartInstance } from './resolvedPieces.js'
import { updateTimeline } from './timeline/generate.js'
import { PieceLifespan, type QueuePartTarget } from '@sofie-automation/blueprints-integration'
import type { SourceLayers } from '@sofie-automation/corelib/dist/dataModel/ShowStyleBase'
import { updatePartInstanceRanksAfterAdlib } from '../updatePartInstanceRanksAndOrphanedState.js'
import { setNextPart } from './setNext.js'
import { logger } from '../logging.js'
import type { ReadonlyDeep } from 'type-fest'
import type { PlayoutRundownModel } from './model/PlayoutRundownModel.js'
import type { PlayoutSegmentModel } from './model/PlayoutSegmentModel.js'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { QuickLoopMarkerType } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { compareMarkerPositions, type MarkerPosition } from '@sofie-automation/corelib/dist/playout/playlist'
import type { QueueablePartAndPieces } from '../blueprints/context/services/PartAndPieceInstanceActionService.js'

export type QueuedAdlibInsertTarget = {
	targetSegment: ReadonlyDeep<PlayoutSegmentModel>
	targetRundown: PlayoutRundownModel
	newRank: number
}

/**
 * Resolve the target Part from a {@link QueuePartTarget}.
 * Uses `targetPartInstanceId` or `targetPartId`, whichever is set.
 */
function resolveRelativePart(playoutModel: PlayoutModel, target?: QueuePartTarget): ReadonlyDeep<DBPart> {
	if (!target) throw new Error(`Cannot resolve relative part: target is undefined`)

	if (target.targetPartInstanceId) {
		const partInstance = playoutModel.getPartInstance(protectString<PartInstanceId>(target.targetPartInstanceId))
		if (partInstance) return partInstance.partInstance.part
	} else if (target.targetPartId) {
		const part = playoutModel.findPart(protectString<PartId>(target.targetPartId))
		if (part) return part
	}

	throw new Error(`Cannot queue part: target "${target.targetPartId ?? target.targetPartInstanceId}" not found`)
}

function getAllPartsInSegment(playoutModel: PlayoutModel, segmentId: SegmentId): ReadonlyDeep<DBPart>[] {
	const partsInSegment = playoutModel.getAllOrderedParts().filter((p) => p.segmentId === segmentId)

	const orphanedParts = playoutModel.loadedPartInstances
		.filter((pi) => pi.partInstance.segmentId === segmentId && pi.partInstance.orphaned)
		.map((pi) => pi.partInstance.part)

	const allParts: ReadonlyDeep<DBPart>[] = [...partsInSegment]
	for (const orphanedPart of orphanedParts) {
		if (!allParts.find((p) => p._id === orphanedPart._id)) {
			allParts.push(orphanedPart)
		}
	}
	allParts.sort((a, b) => a._rank - b._rank)

	return allParts
}

function getRankBeforePart(playoutModel: PlayoutModel, segmentId: SegmentId, beforePart: ReadonlyDeep<DBPart>): number {
	const allParts = getAllPartsInSegment(playoutModel, segmentId)

	const beforeIndex = allParts.findIndex((p) => p._id === beforePart._id)
	if (beforeIndex === -1) {
		throw new Error(`Cannot queue part: target part "${beforePart._id}" not found in segment`)
	}
	if (beforeIndex === 0) {
		return getRank(null, beforePart)
	}
	return getRank(allParts[beforeIndex - 1], beforePart)
}

function getRankAfterPart(playoutModel: PlayoutModel, segmentId: SegmentId, afterPart: ReadonlyDeep<DBPart>): number {
	const allParts = getAllPartsInSegment(playoutModel, segmentId)

	const afterIndex = allParts.findIndex((p) => p._id === afterPart._id)
	if (afterIndex === -1) {
		throw new Error(`Cannot queue part: target part "${afterPart._id}" not found in segment`)
	}
	if (afterIndex === allParts.length - 1) {
		return getRank(afterPart, null)
	}
	return getRank(afterPart, allParts[afterIndex + 1])
}

/**
 * Resolve where an adlibbed part should be inserted in the rundown.
 * When `target` is omitted, inserts after currentPartInstance.
 * When provided, inserts relative to the given part or part instance; before the target unless `after` is true.
 * Rank computation includes orphaned adlib part-instances in the target segment.
 */
export function resolveQueuedAdlibInsertTarget(
	playoutModel: PlayoutModel,
	currentPartInstance: PlayoutPartInstanceModel,
	target?: QueuePartTarget
): QueuedAdlibInsertTarget {
	if (target) {
		const targetPart = resolveRelativePart(playoutModel, target)
		const targetSegment = playoutModel.findSegment(targetPart.segmentId)
		if (!targetSegment) {
			throw new Error(`Segment "${targetPart.segmentId}" not found`)
		}
		if (targetSegment.segment.orphaned) {
			throw new Error(`Cannot queue part: target is in orphaned segment`)
		}

		const targetRundown = playoutModel.getRundown(targetPart.rundownId)
		if (!targetRundown) {
			throw new Error(`Rundown "${targetPart.rundownId}" not found`)
		}

		return {
			targetSegment,
			targetRundown,
			newRank: target.after
				? getRankAfterPart(playoutModel, targetPart.segmentId, targetPart)
				: getRankBeforePart(playoutModel, targetPart.segmentId, targetPart),
		}
	}

	const targetSegment = playoutModel.findSegment(currentPartInstance.partInstance.segmentId)
	if (!targetSegment) {
		throw new Error(`Segment "${currentPartInstance.partInstance.segmentId}" not found`)
	}

	const targetRundown = playoutModel.getRundown(currentPartInstance.partInstance.rundownId)
	if (!targetRundown) {
		throw new Error(`Rundown "${currentPartInstance.partInstance.rundownId}" not found`)
	}

	// Parts are always integers spaced by one, and orphaned PartInstances will be decimals spaced between two Parts
	const currentRank = currentPartInstance.partInstance.part._rank
	const newRank = getRank(currentRank, Math.floor(currentRank + 1))

	return {
		targetSegment,
		targetRundown,
		newRank,
	}
}

export async function innerStartOrQueueAdLibPiece(
	context: JobContext,
	playoutModel: PlayoutModel,
	queue: boolean,
	currentPartInstance: PlayoutPartInstanceModel,
	adLibPiece: AdLibPiece | BucketAdLib
): Promise<PartInstanceId | undefined> {
	const span = context.startSpan('innerStartOrQueueAdLibPiece')
	let queuedPartInstanceId: PartInstanceId | undefined
	if (queue || adLibPiece.toBeQueued) {
		const adlibbedPart: Omit<DBPart, 'segmentId' | 'rundownId' | '_rank'> = {
			_id: getRandomId<PartId>(),
			externalId: '',
			title: adLibPiece.name,
			expectedDuration: adLibPiece.expectedDuration,
			expectedDurationWithTransition: adLibPiece.expectedDuration, // Filled in later
		}

		const genericAdlibPiece = convertAdLibToGenericPiece(adLibPiece, true)
		const newPartInstance = await insertQueuedPartWithPieces(
			context,
			playoutModel,
			currentPartInstance,
			{ part: adlibbedPart, pieces: [genericAdlibPiece] },
			adLibPiece._id,
			undefined
		)
		queuedPartInstanceId = newPartInstance.partInstance._id

		// syncPlayheadInfinitesForNextPartInstance is handled by setNextPart
	} else {
		const genericAdlibPiece = convertAdLibToGenericPiece(adLibPiece, false)
		currentPartInstance.insertAdlibbedPiece(genericAdlibPiece, adLibPiece._id)

		await syncPlayheadInfinitesForNextPartInstance(
			context,
			playoutModel,
			undefined,
			currentPartInstance,
			playoutModel.nextPartInstance
		)
	}

	await updateTimeline(context, playoutModel)

	if (span) span.end()
	return queuedPartInstanceId
}

/**
 * Find the PieceInstance which last played on one of the given source layers.
 *
 * Note: this does not exclude Pieces which are limited to a Branding other than the one selected. It
 * searches back through PartInstances which were played with whatever Branding was selected at the time,
 * so there is no single Branding to resolve the results against.
 */
export async function innerFindLastPieceOnLayer(
	context: JobContext,
	playoutModel: PlayoutModel,
	sourceLayerId: string[],
	originalOnly: boolean,
	customQuery?: MongoQuery<PieceInstance>
): Promise<PieceInstance | undefined> {
	const span = context.startSpan('innerFindLastPieceOnLayer')
	const rundownIds = playoutModel.getRundownIds()

	const query: MongoQuery<PieceInstance> = {
		...customQuery,
		playlistActivationId: playoutModel.playlist.activationId,
		rundownId: { $in: rundownIds },
		'piece.sourceLayerId': { $in: sourceLayerId },
		plannedStartedPlayback: {
			$exists: true,
		},
	}

	if (originalOnly) {
		// Ignore adlibs if using original only
		query.dynamicallyInserted = {
			$exists: false,
		}
	}

	if (span) span.end()

	// Note: This does not want to use the in-memory model, as we want to search as far back as we can
	// TODO - will this cause problems?
	return context.directCollections.PieceInstances.findOne(query, {
		sort: {
			plannedStartedPlayback: -1,
		},
	})
}

/**
 * Find the Piece which was scripted to last play on one of the given source layers.
 *
 * Note: this does not exclude Pieces limited to another Branding, for the same reasons as
 * `innerFindLastPieceOnLayer`. These are Pieces rather than PieceInstances, so they carry no Branding of
 * their own at all.
 */
export async function innerFindLastScriptedPieceOnLayer(
	context: JobContext,
	playoutModel: PlayoutModel,
	sourceLayerId: string[],
	customQuery?: MongoQuery<Piece>
): Promise<Piece | undefined> {
	const span = context.startSpan('innerFindLastScriptedPieceOnLayer')

	const playlist = playoutModel.playlist
	const rundownIds = playoutModel.getRundownIds()

	// TODO - this should throw instead of return more?

	if (!playlist.currentPartInfo || !playlist.activationId) {
		return
	}

	const currentPartInstance = playoutModel.currentPartInstance?.partInstance

	if (!currentPartInstance) {
		return
	}

	const query = {
		...customQuery,
		startRundownId: { $in: rundownIds },
		sourceLayerId: { $in: sourceLayerId },
	}

	const pieces: Array<Pick<Piece, '_id' | 'startPartId' | 'enable'>> =
		await context.directCollections.Pieces.findFetch(query, {
			projection: { _id: 1, startPartId: 1, enable: 1 },
		})

	const pieceIdSet = new Set(pieces.map((p) => p.startPartId))
	const part = playoutModel
		.getAllOrderedParts()
		.filter((p) => pieceIdSet.has(p._id) && p._rank <= currentPartInstance.part._rank)
		.reverse()[0]

	if (!part) {
		return
	}

	const partStarted = currentPartInstance.timings?.plannedStartedPlayback
	const nowInPart = partStarted ? getCurrentTime() - partStarted : 0

	const piecesSortedAsc = pieces
		.filter((p) => p.startPartId === part._id && (p.enable.start === 'now' || p.enable.start <= nowInPart))
		.sort((a, b) => {
			if (a.enable.start === 'now' && b.enable.start === 'now') return 0
			if (a.enable.start === 'now') return -1
			if (b.enable.start === 'now') return 1

			return b.enable.start - a.enable.start
		})

	const piece = piecesSortedAsc.shift()
	if (!piece) {
		return
	}

	const fullPiece = await context.directCollections.Pieces.findOne(piece._id)
	if (!fullPiece) return

	if (span) span.end()
	return fullPiece
}

export async function insertQueuedPartWithPieces(
	context: JobContext,
	playoutModel: PlayoutModel,
	currentPartInstance: PlayoutPartInstanceModel,
	queueablePart: QueueablePartAndPieces,
	fromAdlibId: PieceId | BucketAdLibId | undefined,
	preResolvedTarget?: QueuedAdlibInsertTarget
): Promise<PlayoutPartInstanceModel> {
	const span = context.startSpan('insertQueuedPartWithPieces')

	const { targetSegment, targetRundown, newRank } =
		preResolvedTarget ?? resolveQueuedAdlibInsertTarget(playoutModel, currentPartInstance, queueablePart.target)

	const newPartFull: DBPart = {
		...queueablePart.part,
		segmentId: targetSegment.segment._id,
		rundownId: targetRundown.rundown._id,
		_rank: newRank,
	}

	// Find any rundown defined infinites that we should inherit
	const possiblePieces = await fetchPiecesThatMayBeActiveForPart(context, playoutModel, undefined, newPartFull)
	const infinitePieceInstances = getPieceInstancesForPart(
		context,
		playoutModel,
		currentPartInstance,
		targetRundown,
		newPartFull,
		possiblePieces,
		protectString<PartInstanceId>('') // Replaced inside playoutModel.insertAdlibbedPartInstance
	)

	const newPartInstance = playoutModel.createAdlibbedPartInstance(
		newPartFull,
		queueablePart.pieces,
		fromAdlibId,
		infinitePieceInstances
	)

	updatePartInstanceRanksAfterAdlib(playoutModel, currentPartInstance, newPartInstance)

	await setNextPart(context, playoutModel, newPartInstance, false)

	if (queuedPartFollowsCurrentInQuickLoopOrder(playoutModel, currentPartInstance, newPartInstance)) {
		temporarilyExtendQuickLoop(playoutModel, currentPartInstance, newPartInstance)
	}

	if (span) span.end()

	return newPartInstance
}

function getPartQuickLoopPosition(playoutModel: PlayoutModel, part: ReadonlyDeep<DBPart>): MarkerPosition {
	const rundownIds = playoutModel.getRundownIds()
	const segment = playoutModel.findSegment(part.segmentId)?.segment

	return {
		partRank: part._rank,
		segmentRank: segment?._rank ?? 0,
		rundownRank: rundownIds.indexOf(part.rundownId),
	}
}

function queuedPartFollowsCurrentInQuickLoopOrder(
	playoutModel: PlayoutModel,
	currentPartInstance: PlayoutPartInstanceModel,
	newPartInstance: PlayoutPartInstanceModel
): boolean {
	const currentPart = currentPartInstance.partInstance.part
	const newPart = newPartInstance.partInstance.part

	if (currentPart.segmentId !== newPart.segmentId) {
		return false
	}

	const currentPosition = getPartQuickLoopPosition(playoutModel, currentPart)
	const newPosition = getPartQuickLoopPosition(playoutModel, newPart)
	if (compareMarkerPositions(currentPosition, newPosition) <= 0) {
		return false
	}

	const partsInSegment = getAllPartsInSegment(playoutModel, currentPart.segmentId)
	return !partsInSegment.some(
		(part) => part._id !== newPart._id && part._rank > currentPart._rank && part._rank < newPart._rank
	)
}

function temporarilyExtendQuickLoop(
	playoutModel: PlayoutModel,
	currentPartInstance: PlayoutPartInstanceModel,
	newPartInstance: PlayoutPartInstanceModel
) {
	const existingQuickLoopEnd = playoutModel.playlist.quickLoop?.end
	if (!existingQuickLoopEnd) return

	if (
		existingQuickLoopEnd.type === QuickLoopMarkerType.PART &&
		(currentPartInstance.partInstance.part._id === existingQuickLoopEnd.id ||
			currentPartInstance.partInstance.part._id === existingQuickLoopEnd.overridenId)
	) {
		playoutModel.setQuickLoopMarker('end', {
			type: QuickLoopMarkerType.PART,
			id: newPartInstance.partInstance.part._id,
			overridenId: existingQuickLoopEnd.overridenId ?? existingQuickLoopEnd.id,
		})
	}
}

export function innerStopPieces(
	context: JobContext,
	playoutModel: PlayoutModel,
	sourceLayers: SourceLayers,
	currentPartInstance: PlayoutPartInstanceModel,
	filter: (pieceInstance: ReadonlyDeep<PieceInstance>) => boolean,
	timeOffset: number | undefined
): Array<PieceInstanceId> {
	const span = context.startSpan('innerStopPieces')
	const stoppedInstances: PieceInstanceId[] = []

	const lastStartedPlayback = currentPartInstance.partInstance.timings?.plannedStartedPlayback
	if (lastStartedPlayback === undefined) {
		throw new Error('Cannot stop pieceInstances when partInstance hasnt started playback')
	}

	const resolvedPieces = getResolvedPiecesForCurrentPartInstance(context, sourceLayers, currentPartInstance)
	const stopAt = playoutModel.getNowInPlayout() + (timeOffset ?? 0)
	const relativeStopAt = stopAt - lastStartedPlayback

	for (const resolvedPieceInstance of resolvedPieces) {
		const pieceInstance = resolvedPieceInstance.instance

		// Virtual pieces aren't allowed a timed end
		if (pieceInstance.piece.virtual) continue

		// Check if piece has already had an end defined
		if (pieceInstance.userDuration) continue

		// Caller can filter out pieces
		if (!filter(pieceInstance)) continue

		// Check if piece has started yet
		if (resolvedPieceInstance.resolvedStart == undefined || resolvedPieceInstance.resolvedStart > relativeStopAt)
			continue

		// If there end time of the piece is already known, make sure it is in the future
		if (pieceInstance.plannedStoppedPlayback && pieceInstance.plannedStoppedPlayback <= stopAt) continue

		switch (pieceInstance.piece.lifespan) {
			case PieceLifespan.WithinPart:
			case PieceLifespan.OutOnSegmentChange:
			case PieceLifespan.OutOnRundownChange: {
				logger.info(`Blueprint action: Cropping PieceInstance "${pieceInstance._id}" to ${stopAt}`)

				const pieceInstanceModel = playoutModel.findPieceInstance(pieceInstance._id)
				if (pieceInstanceModel) {
					pieceInstanceModel.pieceInstance.setDuration({
						endRelativeToPart: relativeStopAt,
					})

					stoppedInstances.push(pieceInstance._id)
				} else {
					logger.warn(
						`Blueprint action: Failed to crop PieceInstance "${pieceInstance._id}", it was not found`
					)
				}

				break
			}
			case PieceLifespan.OutOnSegmentEnd:
			case PieceLifespan.OutOnRundownEnd:
			case PieceLifespan.OutOnShowStyleEnd: {
				logger.info(
					`Blueprint action: Cropping PieceInstance "${pieceInstance._id}" to ${stopAt} with a virtual`
				)

				currentPartInstance.insertVirtualPiece(
					relativeStopAt,
					pieceInstance.piece.lifespan,
					pieceInstance.piece.sourceLayerId,
					pieceInstance.piece.outputLayerId
				)

				stoppedInstances.push(pieceInstance._id)
				break
			}
			default:
				assertNever(pieceInstance.piece.lifespan)
		}
	}

	if (span) span.end()
	return stoppedInstances
}
