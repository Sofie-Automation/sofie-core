import type { SourceLayerType, ISourceLayer } from '@sofie-automation/blueprints-integration'
import type { PieceInstance } from '@sofie-automation/corelib/dist/dataModel/PieceInstance'
import { findPieceInstanceToShowFromInstances } from '@sofie-automation/corelib/dist/playout/freezeFrame'
import type { IPropsHeader } from './ClockViewPieceIcon.js'
import { UIShowStyleBases } from '../../Collections.js'
import { PieceInstances } from '../../../collections/index.js'
import type { ReadonlyDeep } from 'type-fest'
import type { PieceExtended } from '@sofie-automation/corelib/src/dataModel/Piece.js'

export interface IFoundPieceInstance {
	sourceLayer: ISourceLayer | undefined
	pieceInstance: ReadonlyDeep<PieceInstance> | undefined
}

export { findPieceInstanceToShowFromInstances }

export function findPieceInstanceToShow(
	props: IPropsHeader,
	selectedLayerTypes: Set<SourceLayerType>
): IFoundPieceInstance {
	const pieceInstances = PieceInstances.find({ partInstanceId: props.partInstanceId }).fetch()
	const showStyleBase = UIShowStyleBases.findOne(props.showStyleBaseId)

	if (!showStyleBase) {
		return {
			sourceLayer: undefined,
			pieceInstance: undefined,
		}
	}

	const sourceLayers = showStyleBase ? showStyleBase.sourceLayers : {}

	return findPieceInstanceToShowFromInstances(pieceInstances, sourceLayers, selectedLayerTypes)
}

export function findPieceExtendedToShowFromOrderedResolvedInstances(
	pieces: PieceExtended[],
	selectedLayerTypes: Set<SourceLayerType>
): PieceExtended | undefined {
	return pieces
		.slice()
		.reverse()
		.find((piece) => {
			if (piece.sourceLayer?.onPresenterScreen && selectedLayerTypes.has(piece.sourceLayer?.type)) {
				return true
			}
		})
}
