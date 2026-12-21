import type { ResolvedPiece } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType, PieceEntity } from '#client-sdk/contracts/entities.js'
import { EntityMapper } from '#client-sdk/mappers/legacy/entityMapper.js'

export class PieceMapper extends EntityMapper<EntityType.PIECE, ResolvedPiece, Pick<PieceEntity, 'partId'>> {
	constructor() {
		super(EntityType.PIECE)
	}

	protected toEntity(piece: ResolvedPiece, parent: Pick<PieceEntity, 'partId'>): PieceEntity {
		return { ...piece, ...parent }
	}
}
