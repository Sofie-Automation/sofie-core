import { expect, type MockedFunction } from 'vitest'
import type { PartInstanceId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import type { PieceInstance, PieceInstancePiece } from '@sofie-automation/corelib/dist/dataModel/PieceInstance'
import type { ReadonlyDeep } from 'type-fest'
import type { PartInstanceAndPieceInstances, PartAndPieces } from '../util.js'
import { findForLayerTestConstants } from './findForLayer/constants.js'
import { context } from './findForLayer/helpers/mockSetup.js'
import type { TimelinePlayoutState } from '../../timeline/lib.js'
import type { findLookaheadObjectsForPart } from '../findObjects.js'

type FindLookaheadObjectsForPartMock = MockedFunction<typeof findLookaheadObjectsForPart>

export function expectInstancesToMatch(
	findLookaheadObjectsForPartMock: FindLookaheadObjectsForPartMock,
	index: number,
	layer: string,
	partInstanceInfo: PartInstanceAndPieceInstances,
	previousPart: PartInstanceAndPieceInstances | undefined,
	playoutState: TimelinePlayoutState
): void {
	expect(findLookaheadObjectsForPartMock).toHaveBeenNthCalledWith(
		index,
		context,
		findForLayerTestConstants.current.part._id,
		layer,
		previousPart?.part.part,
		{
			part: partInstanceInfo.part.part,
			usesInTransition: false,
			pieces: partInstanceInfo.allPieces,
		},
		partInstanceInfo?.part._id,
		playoutState
	)
}

export function createFakePiece(id: string, pieceProps?: Partial<PieceInstancePiece>): PieceInstance {
	return {
		_id: id,
		piece: {
			...(pieceProps ?? {}),
			enable: {
				start: 0,
				...(pieceProps ? pieceProps.enable : {}),
			},
		},
	} as any
}

export function expectPartToMatch(
	findLookaheadObjectsForPartMock: FindLookaheadObjectsForPartMock,
	index: number,
	layer: string,
	partInfo: PartAndPieces,
	previousPart: ReadonlyDeep<DBPart> | undefined,
	currentPartInstanceId: PartInstanceId | null = null,
	playoutState: TimelinePlayoutState,
	nextTimeOffset?: number
): void {
	if (nextTimeOffset)
		expect(findLookaheadObjectsForPartMock).toHaveBeenNthCalledWith(
			index,
			context,
			currentPartInstanceId,
			layer,
			previousPart,
			partInfo,
			null,
			playoutState,
			nextTimeOffset
		)
	else
		expect(findLookaheadObjectsForPartMock).toHaveBeenNthCalledWith(
			index,
			context,
			currentPartInstanceId,
			layer,
			previousPart,
			partInfo,
			null,
			playoutState
		)
}
