import { ActivePlaylistEvent } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType } from '#lsg-client/contracts/entities.js'
import type { Snapshot } from '#lsg-client/mappers/legacy/snapshot.js'
import { TopicMapper } from '#lsg-client/mappers/legacy/topicMapper.js'

/** Adds the status of the active playlist to that playlist, and the timing of the current segment and part to them. */
export class ActivePlaylistTopic extends TopicMapper<'activePlaylist'> {
	/** The active playlist's id from the latest message, or null when none is active. */
	public activePlaylistId: string | null = null

	constructor() {
		super('activePlaylist', [EntityType.PLAYLIST, EntityType.SEGMENT, EntityType.PART])
	}

	protected map(
		{ id, timing, quickLoop, publicData, playoutState, currentSegment, currentPart }: ActivePlaylistEvent,
		snapshot: Snapshot
	): void {
		this.activePlaylistId = id
		// No id: no playlist is active.
		if (id === null) return

		const { timingMode: mode, startedPlayback, expectedStart, expectedDurationMs, expectedEnd } = timing
		snapshot.enrich(EntityType.PLAYLIST, id, {
			timing: { mode, startedPlayback, expectedStart, expectedDurationMs, expectedEnd },
			quickLoop,
			publicData,
			playoutState,
		})

		if (currentSegment) {
			const { expectedDurationMs, budgetDurationMs, countdownType, projectedEndTime } = currentSegment.timing
			snapshot.enrich(EntityType.SEGMENT, currentSegment.id, {
				timing: { expectedDurationMs, budgetDurationMs, countdownType, projectedEndTime },
			})

			for (const part of currentSegment.parts) {
				snapshot.enrich(EntityType.PART, part.id, {
					timing: { expectedDurationMs: part.timing.expectedDurationMs },
				})
			}
		}

		if (currentPart) {
			// startTime is left out: the gateway derives it from the reported or planned playback the part already has.
			const { expectedDurationMs, projectedEndTime } = currentPart.timing
			snapshot.enrich(EntityType.PART, currentPart.id, { timing: { expectedDurationMs, projectedEndTime } })
		}
	}
}
