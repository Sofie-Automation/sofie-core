import type { OutputLayer } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType, OutputLayerEntity } from '#client-sdk/contracts/entities.js'
import { EntityMapper } from '#client-sdk/mappers/legacy/entityMapper.js'

export class OutputLayerMapper extends EntityMapper<
	EntityType.OUTPUT_LAYER,
	OutputLayer,
	Pick<OutputLayerEntity, 'playlistId'>
> {
	constructor() {
		super(EntityType.OUTPUT_LAYER)
	}

	protected toEntity(layer: OutputLayer, parent: Pick<OutputLayerEntity, 'playlistId'>): OutputLayerEntity {
		return { ...layer, ...parent }
	}
}
