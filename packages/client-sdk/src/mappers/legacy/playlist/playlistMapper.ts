import {
	ActivePlaylistTimingMode,
	ResolvedPlaylistEvent,
	ResolvedPlaylistTimingType,
} from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType, PlaylistEntity, PlaylistTimingEntity } from '#client-sdk/contracts/entities.js'
import { EntityMapper } from '#client-sdk/mappers/legacy/entityMapper.js'

export class PlaylistMapper extends EntityMapper<EntityType.PLAYLIST, ResolvedPlaylistEvent, Record<string, never>> {
	constructor() {
		super(EntityType.PLAYLIST)
	}

	protected toEntity({
		event: _event,
		rundowns: _rundowns,
		tTimers: _tTimers,
		timing,
		...playlist
	}: ResolvedPlaylistEvent): PlaylistEntity {
		return { ...playlist, timing: this.timingOf(timing) }
	}

	/** The timing in the shape every topic shares: one mode enum, and absent instead of null. */
	private timingOf({
		type,
		startedPlayback,
		expectedDurationMs,
		expectedEnd,
	}: ResolvedPlaylistEvent['timing']): PlaylistTimingEntity {
		return {
			mode:
				type === ResolvedPlaylistTimingType.BACK
					? ActivePlaylistTimingMode.BACK_MINUS_TIME
					: ActivePlaylistTimingMode.FORWARD_MINUS_TIME,
			startedPlayback: startedPlayback ?? undefined,
			expectedDurationMs: expectedDurationMs ?? undefined,
			expectedEnd: expectedEnd ?? undefined,
		}
	}
}
