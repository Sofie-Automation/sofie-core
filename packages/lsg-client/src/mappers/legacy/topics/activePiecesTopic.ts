import type { ActivePiecesEvent } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType } from '#lsg-client/contracts/entities.js'
import type { Snapshot } from '#lsg-client/mappers/legacy/snapshot.js'
import { TopicMapper } from '#lsg-client/mappers/legacy/topicMapper.js'

/** Marks the pieces on air in the active playlist, and lists the AB sessions they use. */
export class ActivePiecesTopic extends TopicMapper<'activePieces'> {
	constructor() {
		super('activePieces', [EntityType.PIECE, EntityType.AB_SESSION])
	}

	protected map({ rundownPlaylistId: playlistId, activePieces }: ActivePiecesEvent, snapshot: Snapshot): void {
		this.playlistId = playlistId
		// No playlist id: no playlist is active.
		if (playlistId === null) return

		for (const { id: instanceId, abSessions } of activePieces) {
			// The gateway sends the piece instance id here, which the resolvedPlaylist topic has as instanceId.
			// The AB sessions here carry the assigned players, so they replace the resolved ones when there are any.
			snapshot.enrichWhere(EntityType.PIECE, (piece) => piece.instanceId === instanceId, {
				isActive: true,
				abSessions: abSessions?.length ? abSessions : undefined,
			})

			// Pieces sharing a session add it more than once, with the same id: the snapshot keeps one.
			for (const session of abSessions ?? []) {
				const id = `${session.poolName}:${session.sessionName}`
				snapshot.add(EntityType.AB_SESSION, { ...session, id, playlistId }, { playlistId })
			}
		}
	}
}
