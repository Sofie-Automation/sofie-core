import type { TTimerStatus } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType, TTimerEntity } from '#client-sdk/contracts/entities.js'
import { EntityMapper } from '#client-sdk/mappers/legacy/entityMapper.js'

export class TTimerMapper extends EntityMapper<EntityType.T_TIMER, TTimerStatus, Pick<TTimerEntity, 'playlistId'>> {
	constructor() {
		super(EntityType.T_TIMER)
	}

	protected toEntity(timer: TTimerStatus, parent: Pick<TTimerEntity, 'playlistId'>): TTimerEntity {
		return { ...timer, id: `${parent.playlistId}:${timer.index}`, ...parent }
	}
}
