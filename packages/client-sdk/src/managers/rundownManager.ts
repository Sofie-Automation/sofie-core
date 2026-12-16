import { BaseManager } from './base.js'
import { Rundown } from '#client-sdk/structures/rundown.js'
import type { RundownEntity } from '#client-sdk/contracts/entities.js'
import { SofieClient } from '#client-sdk/client/index.js'
import type { Unsubscribe } from '#client-sdk/contracts/eventSource.js'

/** Holds the active playlist's rundowns: read them with get and all. */
export class RundownManager extends BaseManager<Rundown, RundownEntity> {
	protected override readonly events = {
		create: 'rundownCreate',
		update: 'rundownUpdate',
		delete: 'rundownDelete',
	} as const

	constructor(client: SofieClient) {
		super(client, Rundown)
		this.linkToParent(client.playlists, 'playlistId')
	}

	/** Emits rundownChange whenever the active playlist's current part moves into another rundown, until stopped. */
	watchChange(): Unsubscribe {
		return this.client._watchSofieChanges(
			(client) => client.playlists.all().find((playlist) => playlist.isActive)?.currentRundown,
			(rundown, previous) => {
				if (rundown) this.emit('rundownChange', rundown, previous)
			}
		)
	}
}
