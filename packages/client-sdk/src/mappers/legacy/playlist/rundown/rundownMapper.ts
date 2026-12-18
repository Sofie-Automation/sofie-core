import type { ResolvedRundown } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType, RundownEntity } from '#client-sdk/contracts/entities.js'
import { EntityMapper } from '#client-sdk/mappers/legacy/entityMapper.js'
import type { Snapshot } from '#client-sdk/mappers/legacy/snapshot.js'
import { SegmentMapper } from './segment/segmentMapper.js'

export class RundownMapper extends EntityMapper<
	EntityType.RUNDOWN,
	ResolvedRundown,
	Pick<RundownEntity, 'playlistId'>
> {
	private readonly segments = new SegmentMapper()

	constructor() {
		super(EntityType.RUNDOWN)
	}

	protected toEntity(
		{ segments: _segments, ...rundown }: ResolvedRundown,
		parent: Pick<RundownEntity, 'playlistId'>
	): RundownEntity {
		return { ...rundown, ...parent }
	}

	protected override mapChildren(raw: ResolvedRundown, rundown: RundownEntity, snapshot: Snapshot): void {
		this.segments.mapAll(raw.segments, { rundownId: rundown.id }, snapshot)
	}
}
