import type { AbSessionEntity } from '#client-sdk/contracts/entities.js'
import { Base } from './base.js'
import type { Piece } from './piece.js'
import type { Playlist } from './playlist.js'
import { SofieClient } from '#client-sdk/client/index.js'

/**
 * An AB playback session of the active playlist, with the player it got.
 * Only sessions of pieces on air are known for now.
 */
export class AbSession extends Base<AbSessionEntity> {
	/**
	 * Id of the playlist this session belongs to.
	 * @internal
	 */
	private playlistId!: string
	/** The name of the AB Pool this session is for */
	public poolName!: string
	/** Name of the session */
	public sessionName!: string
	/** The assigned player ID */
	public playerId!: string | number

	constructor(client: SofieClient, data: AbSessionEntity) {
		super(client)
		this.id = data.id
		this._applyData(data)
		this.observeFields()
	}

	/** The playlist this session belongs to, or undefined while it isn't known (yet). */
	get playlist(): Playlist | undefined {
		return this.client.playlists.get(this.playlistId)
	}

	/** The pieces on air that use this session. */
	get pieces(): Piece[] {
		return this.client.pieces
			.all()
			.filter(
				(piece) =>
					piece.isActive &&
					piece.abSessions?.some(
						(session) => session.poolName === this.poolName && session.sessionName === this.sessionName
					)
			)
	}

	protected _applyData(data: AbSessionEntity): void {
		this.playlistId = data.playlistId
		this.poolName = data.poolName
		this.sessionName = data.sessionName
		this.playerId = data.playerId
	}
}
