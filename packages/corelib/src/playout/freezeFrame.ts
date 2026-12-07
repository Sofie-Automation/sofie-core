import { SourceLayerType, type ISourceLayer, type VTContent } from '@sofie-automation/blueprints-integration'
import type { ReadonlyDeep } from 'type-fest'
import type { PieceInstance } from '../dataModel/PieceInstance.js'
import type { SourceLayers } from '../dataModel/ShowStyleBase.js'

export interface FoundPieceInstance {
	sourceLayer: ISourceLayer | undefined
	pieceInstance: ReadonlyDeep<PieceInstance> | undefined
}

/**
 * The PieceInstance that the presenter's screens show for a PartInstance: of the PieceInstances on a layer of one of
 * the types, that is shown on the presenter's screen, the one that starts last, or else the one on the layer of the
 * highest rank.
 */
export function findPieceInstanceToShowFromInstances(
	pieceInstances: ReadonlyDeep<PieceInstance[]>,
	sourceLayers: SourceLayers,
	selectedLayerTypes: ReadonlySet<SourceLayerType>
): FoundPieceInstance {
	let foundSourceLayer: ISourceLayer | undefined
	let foundPiece: ReadonlyDeep<PieceInstance> | undefined

	for (const pieceInstance of pieceInstances) {
		const layer = sourceLayers[pieceInstance.piece.sourceLayerId]
		if (layer && layer.onPresenterScreen && selectedLayerTypes.has(layer.type)) {
			if (foundSourceLayer && foundPiece) {
				if (
					pieceInstance.piece.enable &&
					foundPiece.piece.enable &&
					((pieceInstance.piece.enable.start || 0) > (foundPiece.piece.enable.start || 0) ||
						layer._rank >= foundSourceLayer._rank) // TODO: look into this, what should the do, really?
				) {
					foundSourceLayer = layer
					foundPiece = pieceInstance
				}
			} else {
				foundSourceLayer = layer
				foundPiece = pieceInstance
			}
		}
	}

	return {
		sourceLayer: foundSourceLayer,
		pieceInstance: foundPiece,
	}
}

/** The layer types of the PieceInstances that the freeze countdown counts down to */
export const FREEZE_COUNTDOWN_LAYER_TYPES: ReadonlySet<SourceLayerType> = new Set([
	SourceLayerType.GRAPHICS,
	SourceLayerType.STUDIO_SCREEN,
	SourceLayerType.LIVE_SPEAK,
	SourceLayerType.REMOTE,
	SourceLayerType.REMOTE_SPEAK,
	SourceLayerType.SPLITS,
	SourceLayerType.VT,
	SourceLayerType.CAMERA,
])

/** The Part that is on air, as far as its freeze-frame is concerned */
export interface FreezeFramePart {
	/** When the Part starts, or started, playing (its `plannedStartedPlayback`) */
	plannedStartedPlayback: number | undefined
	autoNext: boolean
	/** The Part's expected duration, with its transition. Undefined when the Part has no planned length */
	expectedDuration: number | undefined
}

/**
 * When the clip of the on-air Part freezes on its last frame, if it does. The clip is the one that the presenter's
 * screens show. It freezes when it ends before the Part does: at any time, for a Part that nexts automatically, or
 * more than 0.5 s before, for a Part that is taken by hand, as an operator takes about then anyway. It also freezes in
 * a Part that has no planned length, as nothing ends that Part but a take. A clip that is longer than the Part, or
 * that loops, does not freeze, as the Part ends first. This is the moment that the freeze countdowns on the Rundown
 * header and the Presenter and Director screens count down to.
 *
 * @returns The moment the clip freezes, or undefined if it does not freeze, or the Part has no start yet
 */
export function calculateFreezeFrameTime(
	part: FreezeFramePart,
	pieceInstances: ReadonlyDeep<PieceInstance[]>,
	sourceLayers: SourceLayers
): number | undefined {
	if (!part.plannedStartedPlayback) return undefined

	const { pieceInstance, sourceLayer } = findPieceInstanceToShowFromInstances(
		pieceInstances,
		sourceLayers,
		FREEZE_COUNTDOWN_LAYER_TYPES
	)
	const piece = pieceInstance?.piece
	if (!sourceLayer || !piece?.content) return undefined

	const content = piece.content as ReadonlyDeep<VTContent>
	const sourceDuration = content.sourceDuration
	if (!sourceDuration || content.loop) return undefined

	const seek = content.seek || 0
	const postrollDuration = content.postrollDuration || 0
	const pieceStart = typeof piece.enable.start !== 'number' ? 0 : piece.enable.start
	const clipEnds = pieceStart + (sourceDuration - seek)
	const partEnds = part.expectedDuration
	const freezes = !partEnds || clipEnds < (part.autoNext ? partEnds : partEnds - 500)
	if (!freezes) return undefined

	return part.plannedStartedPlayback + clipEnds + postrollDuration
}
