import {
	ActivePlaylistTimingMode,
	ResolvedPlaylistEvent,
	ResolvedPlaylistTimingType,
} from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType, PlaylistEntity, PlaylistTimingEntity } from '#client-sdk/contracts/entities.js'
import { EntityMapper } from '#client-sdk/mappers/legacy/entityMapper.js'
import type { Snapshot } from '#client-sdk/mappers/legacy/snapshot.js'
import { RundownMapper } from './rundown/rundownMapper.js'
import { OutputLayerMapper } from './outputLayer/outputLayerMapper.js'
import { SourceLayerMapper } from './sourceLayer/sourceLayerMapper.js'
import { TTimerMapper } from './tTimer/tTimerMapper.js'

export class PlaylistMapper extends EntityMapper<EntityType.PLAYLIST, ResolvedPlaylistEvent, Record<string, never>> {
	private readonly rundowns = new RundownMapper()
	private readonly sourceLayers = new SourceLayerMapper()
	private readonly outputLayers = new OutputLayerMapper()
	private readonly tTimers = new TTimerMapper()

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

	protected override mapChildren(raw: ResolvedPlaylistEvent, playlist: PlaylistEntity, snapshot: Snapshot): void {
		const parent = { playlistId: playlist.id }
		this.rundowns.mapAll(raw.rundowns, parent, snapshot)
		this.tTimers.mapAll(raw.tTimers, parent, snapshot)

		// Every segment lists the layers it uses; the snapshot keeps each layer once.
		const segments = raw.rundowns.flatMap((rundown) => rundown.segments)
		this.sourceLayers.mapAll(
			segments.flatMap((segment) => segment.sourceLayers),
			parent,
			snapshot
		)
		this.outputLayers.mapAll(
			segments.flatMap((segment) => segment.outputLayers),
			parent,
			snapshot
		)
	}
}
