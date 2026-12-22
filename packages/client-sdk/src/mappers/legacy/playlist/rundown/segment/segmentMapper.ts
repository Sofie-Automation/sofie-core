import type { ResolvedSegment } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType, SegmentEntity } from '#client-sdk/contracts/entities.js'
import { EntityMapper } from '#client-sdk/mappers/legacy/entityMapper.js'
import type { Snapshot } from '#client-sdk/mappers/legacy/snapshot.js'
import { PartMapper } from './part/partMapper.js'

export class SegmentMapper extends EntityMapper<EntityType.SEGMENT, ResolvedSegment, Pick<SegmentEntity, 'rundownId'>> {
	private readonly parts = new PartMapper()

	constructor() {
		super(EntityType.SEGMENT)
	}

	protected toEntity(
		{ parts: _parts, sourceLayers: _sourceLayers, outputLayers: _outputLayers, ...segment }: ResolvedSegment,
		parent: Pick<SegmentEntity, 'rundownId'>
	): SegmentEntity {
		return { ...segment, ...parent }
	}

	protected override mapChildren(raw: ResolvedSegment, segment: SegmentEntity, snapshot: Snapshot): void {
		this.parts.mapAll(raw.parts, { segmentId: segment.id }, snapshot)
	}
}
