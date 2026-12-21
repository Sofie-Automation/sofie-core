import { useMemo } from 'react'
import type {
	AbPlaybackDebugInfo,
	AbPlaybackDebugPiece,
	AbPlaybackPoolDebugInfo,
	SessionRequest,
} from '@sofie-automation/corelib/dist/dataModel/AbPlaybackDebug'
import type {
	ABSessionAssignment,
	ABSessionAssignments,
} from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'

export type SessionStatus = 'kept' | 'moved' | 'new' | 'lookahead' | 'lookaheadUnassigned' | 'failed' | 'failedOptional'

export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
	kept: 'Kept player',
	moved: 'Moved player',
	new: 'New assignment',
	lookahead: 'Lookahead',
	lookaheadUnassigned: 'Lookahead (no player)',
	failed: '⚠ Failed',
	failedOptional: '⚠ Failed (optional)',
}

export interface SessionRow {
	request: SessionRequest
	previous: ABSessionAssignment | undefined
	status: SessionStatus
	pieces: AbPlaybackDebugPiece[]
	lookaheadObjectIds: string[]
}

function getSessionStatus(
	pool: AbPlaybackPoolDebugInfo,
	request: SessionRequest,
	previous: ABSessionAssignment | undefined
): SessionStatus {
	if (pool.result.failedRequired.some((f) => f.id === request.id)) return 'failed'
	if (pool.result.failedOptional.some((f) => f.id === request.id)) return 'failedOptional'
	if (request.lookaheadRank !== undefined) return request.playerId !== undefined ? 'lookahead' : 'lookaheadUnassigned'
	if (!previous) return 'new'
	return previous.playerId === request.playerId ? 'kept' : 'moved'
}

export function useSessionRows(
	debug: AbPlaybackDebugInfo,
	poolName: string,
	pool: AbPlaybackPoolDebugInfo
): SessionRow[] {
	return useMemo(() => {
		const previousAssignments: ABSessionAssignments = debug.previousAssignments[poolName] ?? {}

		return pool.result.requests.map((request) => {
			const previous = previousAssignments[request.id]
			return {
				request,
				previous,
				status: getSessionStatus(pool, request, previous),
				pieces: pool.pieces.filter((p) => p.sessionId === request.id),
				lookaheadObjectIds: pool.lookaheadGroups.find((g) => g.sessionId === request.id)?.objectIds ?? [],
			}
		})
	}, [debug, poolName, pool])
}
