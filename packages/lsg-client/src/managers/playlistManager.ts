import { BaseManager } from './base.js'
import { SofieClient } from '#lsg-client/client/index.js'
import { Playlist } from '#lsg-client/structures/playlist.js'
import type { PlaylistEntity } from '#lsg-client/contracts/entities.js'

export class PlaylistManager extends BaseManager<Playlist, PlaylistEntity> {
	protected override readonly events = {
		create: 'playlistCreate',
		update: 'playlistUpdate',
		delete: 'playlistDelete',
	} as const

	// eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types
	constructor(client: SofieClient) {
		// We pass the Playlist class itself here
		super(client, Playlist)
	}

	protected override onUpdate(old: Playlist, current: Playlist): void {
		if (!old.isActive && current.isActive) this.emit('playlistActivate', current)
		else if (old.isActive && !current.isActive) this.emit('playlistDeactivate', current)
		else if (current.isActive && old.isRehearsal !== current.isRehearsal) this.emit('playlistModeChange', current)
	}
}
