import { BaseManager } from './base.js'
import { Piece } from '#lsg-client/structures/piece.js'
import type { PieceEntity } from '#lsg-client/contracts/entities.js'
import { SofieClient } from '#lsg-client/client/index.js'

export class PieceManager extends BaseManager<Piece, PieceEntity> {
	protected override readonly events = {
		create: 'pieceCreate',
		update: 'pieceUpdate',
		delete: 'pieceDelete',
	} as const

	constructor(client: SofieClient) {
		super(client, Piece)
		this.linkToParent(client.parts, 'partId')
	}

	/** Pieces have no rank: they are ordered by where they start in their part. */
	protected override rankOf(piece: PieceEntity): number {
		return piece.timing.startMs ?? 0
	}

	// An adLibbed piece can arrive already on air, so it starts without ever being updated.
	protected override onCreate(created: Piece): void {
		if (created.isActive) this.emit('pieceStart', created)
	}

	protected override onUpdate(old: Piece, current: Piece): void {
		if (!old.isActive && current.isActive) this.emit('pieceStart', current)
		else if (old.isActive && !current.isActive) this.emit('pieceEnd', current)
	}

	protected override onDelete(deleted: Piece): void {
		if (deleted.isActive) this.emit('pieceEnd', deleted)
	}
}
