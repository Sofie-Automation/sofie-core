import { unprotectString } from '@sofie-automation/shared-lib/dist/lib/protectedString'
import type { PieceExtended } from '@sofie-automation/corelib/dist/dataModel/Piece'
import type { PartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import type { TimerState } from '@sofie-automation/corelib/dist/dataModel/TimerState'
import type { AbSessionAssignment, ResolvedPiece } from '@sofie-automation/live-status-gateway-api'

/**
 * Converts a resolved `PieceExtended` model into the gateway API `ResolvedPiece` shape.
 * The timings of its part instance place the piece's timers in time; without them, the part has not been taken.
 */
export function toResolvedPieceStatus(
	pieceExtended: PieceExtended,
	partTimings?: PartInstance['timings']
): ResolvedPiece {
	const piece = pieceExtended
	const instance = piece.instance
	const basePiece = instance?.piece ?? {}
	const startMs = getStartMs(piece, basePiece)
	const durationMs = getDurationMs(piece, instance, startMs, basePiece)
	const createdByAdLib = !!instance?.dynamicallyInserted
	const abSessions = toAbSessions(basePiece)

	return {
		id: unprotectString(basePiece._id),
		instanceId: instance?._id ? unprotectString(instance._id) : undefined,
		createdByAdLib,
		externalId: basePiece.externalId ?? '',
		name: basePiece.name ?? '',
		priority: instance?.priority ?? 0,
		sourceLayerId: basePiece.sourceLayerId ?? '',
		outputLayerId: basePiece.outputLayerId ?? '',
		invalid: !!basePiece.invalid,
		publicData: basePiece.publicData,
		timing: {
			startMs,
			durationMs,
			prerollMs: basePiece.prerollDuration,
			...getTimers(instance, partTimings, startMs, durationMs),
		},
		tags: basePiece.tags ? [...basePiece.tags] : [],
		abSessions,
	}
}

/** Resolves piece start offset from rendered data or blueprint timing metadata. */
function getStartMs(
	piece: PieceExtended,
	basePiece: NonNullable<PieceExtended['instance']>['piece'] | Record<string, never>
) {
	if (typeof piece.renderedInPoint === 'number') return piece.renderedInPoint
	if (typeof basePiece?.enable?.start === 'number') return basePiece.enable.start
	return undefined
}

/** Resolves duration using runtime render first, then fallback timing metadata. */
function getDurationMs(
	piece: PieceExtended,
	instance: PieceExtended['instance'],
	startMs: number | undefined,
	basePiece: NonNullable<PieceExtended['instance']>['piece'] | Record<string, never>
) {
	if (typeof piece.renderedDuration === 'number') return piece.renderedDuration

	const durationFromEnable = typeof basePiece?.enable?.duration === 'number' ? basePiece.enable.duration : undefined
	const durationFromUserDuration =
		typeof instance?.userDuration?.endRelativeToPart === 'number' && typeof startMs === 'number'
			? Math.max(0, instance.userDuration.endRelativeToPart - startMs)
			: undefined
	const durationFromResolvedEndCap =
		typeof instance?.resolvedEndCap === 'number' && typeof startMs === 'number'
			? Math.max(0, instance.resolvedEndCap - startMs)
			: undefined

	return durationFromUserDuration ?? durationFromResolvedEndCap ?? durationFromEnable
}

/**
 * Builds the timers of a piece from the planned playback times of the piece and its part.
 * Sofie sets those times as the piece starts and stops, and each change sends the topic again, so the timers need no clock here.
 */
function getTimers(
	instance: PieceExtended['instance'],
	partTimings: PartInstance['timings'],
	startMs: number | undefined,
	durationMs: number | undefined
): { countdown: TimerState | null; played: TimerState | null; remaining: TimerState | null } {
	const started = instance?.plannedStartedPlayback
	const stopped = started !== undefined ? instance?.plannedStoppedPlayback : undefined
	const partStarted = partTimings?.plannedStartedPlayback
	const partStopped = partTimings?.plannedStoppedPlayback

	let countdown: TimerState | null = null
	if (started === undefined && startMs !== undefined && partStopped === undefined) {
		// Until its part is on air, the countdown holds at the piece's offset in the part
		countdown =
			partStarted !== undefined
				? { paused: false, zeroTime: partStarted + startMs - (partTimings?.playOffset ?? 0) }
				: { paused: true, duration: startMs }
	}

	let played: TimerState | null = null
	if (started !== undefined) {
		played =
			stopped !== undefined ? { paused: true, duration: started - stopped } : { paused: false, zeroTime: started }
	}

	let remaining: TimerState | null = null
	if (durationMs !== undefined) {
		if (started === undefined) remaining = { paused: true, duration: durationMs }
		else if (stopped !== undefined) remaining = { paused: true, duration: started + durationMs - stopped }
		else remaining = { paused: false, zeroTime: started + durationMs }
	}

	return { countdown, played, remaining }
}

/** Normalizes ad-lib AB sessions to a strict API-safe shape. */
function toAbSessions(basePiece: NonNullable<PieceExtended['instance']>['piece'] | Record<string, never>) {
	if (!Array.isArray(basePiece.abSessions)) return undefined

	return basePiece.abSessions
		.filter(
			(s): s is AbSessionAssignment =>
				!!s && typeof s.poolName === 'string' && typeof s.sessionName === 'string' && 'playerId' in s
		)
		.map((s) => ({ poolName: s.poolName, sessionName: s.sessionName, playerId: s.playerId }))
}
