import type { SourceLayer } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType, SourceLayerEntity } from '#client-sdk/contracts/entities.js'
import { EntityMapper } from '#client-sdk/mappers/legacy/entityMapper.js'

export class SourceLayerMapper extends EntityMapper<
	EntityType.SOURCE_LAYER,
	SourceLayer,
	Pick<SourceLayerEntity, 'playlistId'>
> {
	constructor() {
		super(EntityType.SOURCE_LAYER)
	}

	protected toEntity(layer: SourceLayer, parent: Pick<SourceLayerEntity, 'playlistId'>): SourceLayerEntity {
		return { ...layer, ...parent }
	}
}
