import { Entities, EntityType } from '#client-sdk/contracts/entities.js'
import { GranularEvents, GranularSource } from '#client-sdk/contracts/granularSource.js'
import type { ClientJSON } from '#client-sdk/client/index.js'
import { Playlist, type PlaylistJSON } from '#client-sdk/structures/playlist.js'
import { Studio } from '#client-sdk/structures/studio.js'

/**
 * Turns what client.toJSON wrote back into entity events.
 * Each entity type is sent once, as sync upserts, when it gets its first listener: loading it is no change in Sofie.
 */
export class JsonSource extends GranularSource {
	/** The entities of the JSON, by type. */
	private readonly entities = new Map<EntityType, unknown[]>()

	constructor(json: ClientJSON) {
		super()
		for (const studio of json.studios) this.add(EntityType.STUDIO, Studio.entityOf(studio))
		for (const playlist of json.playlists) this.addPlaylist(playlist)
	}

	protected override onFirstListener(type: EntityType): void {
		for (const entity of this.entities.get(type) ?? []) {
			const event = { type: 'upsert', entity, sync: true } as GranularEvents[typeof type][0]
			this.emit(type, ...([event] as GranularEvents[typeof type]))
		}
	}

	private addPlaylist(playlist: PlaylistJSON): void {
		this.add(EntityType.PLAYLIST, Playlist.entityOf(playlist))
	}

	private add<K extends EntityType>(type: K, entity: Entities[K]): void {
		const entities = this.entities.get(type) ?? []
		entities.push(entity)
		this.entities.set(type, entities)
	}
}
