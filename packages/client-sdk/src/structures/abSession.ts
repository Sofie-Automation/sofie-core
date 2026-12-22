import type { AbSessionEntity } from '#client-sdk/contracts/entities.js'
import { Base, type Serialized } from './base.js'
import type { Piece } from './piece.js'
import type { Playlist } from './playlist.js'
import { SofieClient } from '#client-sdk/client/index.js'

/** The data fields of an AB session. */
export interface AbSessionData {
	/** Unique id of the AB session. */
	id: string
	/** The name of the AB Pool this session is for */
	poolName: string
	/** Name of the session */
	sessionName: string
	/** The assigned player ID */
	playerId: string | number
}

/** An AB session in a snapshot, in its playlist's `abSessions`. Its playlist is given by id. */
export interface AbSessionJSON extends Serialized<AbSessionData> {
	/** Id of the playlist this session belongs to. */
	playlistId: string
}

/**
 * An AB playback session of the active playlist, with the player it got.
 * Only sessions of pieces on air are known for now.
 */
export class AbSession extends Base<AbSessionEntity, AbSessionJSON> implements AbSessionData {
	/**
	 * Id of the playlist this session belongs to.
	 * @internal
	 */
	private playlistId!: string
	public poolName!: string
	public sessionName!: string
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

	/** @internal */
	static entityOf(this: void, json: AbSessionJSON): AbSessionEntity {
		return json
	}

	protected _applyData(data: AbSessionEntity): void {
		this.playlistId = data.playlistId
		this.poolName = data.poolName
		this.sessionName = data.sessionName
		this.playerId = data.playerId
	}
}
