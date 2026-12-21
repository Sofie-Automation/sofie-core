import { BaseManager } from './base.js'
import { Piece } from '#client-sdk/structures/piece.js'
import type { PieceEntity } from '#client-sdk/contracts/entities.js'
import { SofieClient } from '#client-sdk/client/index.js'

/** Holds the active playlist's pieces: read them with get and all. */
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

	/** The piece with this instance id, or undefined if it isn't cached. */
	getByInstanceId(instanceId: string): Piece | undefined {
		return this.all().find((piece) => piece.instanceId === instanceId)
	}

	/** A piece with this Sofie piece id, or undefined if none is cached. A piece that spans parts gives the one in its first part. */
	getByPieceId(pieceId: string): Piece | undefined {
		return this.all().find((piece) => piece.pieceId === pieceId)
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
