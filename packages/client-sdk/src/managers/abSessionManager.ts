import { BaseManager } from './base.js'
import { AbSession } from '#client-sdk/structures/abSession.js'
import type { AbSessionEntity } from '#client-sdk/contracts/entities.js'
import { SofieClient } from '#client-sdk/client/index.js'

/** Holds the AB sessions of the pieces on air: read them with get and all. */
export class AbSessionManager extends BaseManager<AbSession, AbSessionEntity> {
	// A session only exists while a piece on air uses it, so its create and delete are its start and end.
	protected override readonly events = {
		create: 'abSessionStart',
		delete: 'abSessionEnd',
	} as const

	constructor(client: SofieClient) {
		super(client, AbSession)
		this.linkToParent(client.playlists, 'playlistId')
	}

	/** AB sessions have no rank: they keep the order they arrived in. */
	protected override rankOf(): number {
		return 0
	}
}
