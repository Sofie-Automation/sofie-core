import { BaseManager } from './base.js'
import { SofieClient } from '#client-sdk/client/index.js'
import { Playlist } from '#client-sdk/structures/playlist.js'
import type { PlaylistEntity } from '#client-sdk/contracts/entities.js'

/** Holds the playlists: read them with get and all, and the active one with active. */
export class PlaylistManager extends BaseManager<Playlist, PlaylistEntity> {
	protected override readonly events = {
		create: 'playlistCreate',
		update: 'playlistUpdate',
		delete: 'playlistDelete',
	} as const

	constructor(client: SofieClient) {
		// We pass the Playlist class itself here
		super(client, Playlist)
	}

	/** The playlist that is on air or in rehearsal, if any. */
	get active(): Playlist | undefined {
		return this.all().find((playlist) => playlist.isActive)
	}

	protected override onCreate(created: Playlist): void {
		if (created.isActive) this.emit('playlistActivate', created)
	}

	protected override onUpdate(old: Playlist, current: Playlist): void {
		if (!old.isActive && current.isActive) this.emit('playlistActivate', current)
		else if (old.isActive && !current.isActive) this.emit('playlistDeactivate', current)
		else if (current.isActive && old.isRehearsal !== current.isRehearsal) this.emit('playlistModeChange', current)
	}

	protected override onDelete(deleted: Playlist): void {
		if (deleted.isActive) this.emit('playlistDeactivate', deleted)
	}
}
