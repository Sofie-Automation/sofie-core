import { Entities, EntityType } from '#client-sdk/contracts/entities.js'
import { GranularEvents, GranularSource } from '#client-sdk/contracts/granularSource.js'
import type { ClientJSON } from '#client-sdk/client/index.js'
import { AbSession } from '#client-sdk/structures/abSession.js'
import { AdLib, type AdLibJSON } from '#client-sdk/structures/adLib.js'
import { Bucket } from '#client-sdk/structures/bucket.js'
import { Notification, type NotificationJSON } from '#client-sdk/structures/notification.js'
import { OutputLayer } from '#client-sdk/structures/outputLayer.js'
import { Package } from '#client-sdk/structures/package.js'
import { Part, type PartJSON } from '#client-sdk/structures/part.js'
import { Piece } from '#client-sdk/structures/piece.js'
import { Playlist, type PlaylistJSON } from '#client-sdk/structures/playlist.js'
import { Rundown, type RundownJSON } from '#client-sdk/structures/rundown.js'
import { Segment, type SegmentJSON } from '#client-sdk/structures/segment.js'
import { SourceLayer } from '#client-sdk/structures/sourceLayer.js'
import { Studio } from '#client-sdk/structures/studio.js'
import { TTimer } from '#client-sdk/structures/tTimer.js'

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
		for (const bucket of json.buckets) {
			this.add(EntityType.BUCKET, Bucket.entityOf(bucket))
			this.addAdLibs(bucket.adLibs)
		}
		for (const playlist of json.playlists) this.addPlaylist(playlist)
		this.addNotifications(json.notifications)
	}

	protected override onFirstListener(type: EntityType): void {
		for (const entity of this.entities.get(type) ?? []) {
			const event = { type: 'upsert', entity, sync: true } as GranularEvents[typeof type][0]
			this.emit(type, ...([event] as GranularEvents[typeof type]))
		}
	}

	private addPlaylist(playlist: PlaylistJSON): void {
		this.add(EntityType.PLAYLIST, Playlist.entityOf(playlist))
		for (const rundown of playlist.rundowns) this.addRundown(rundown)
		for (const layer of playlist.sourceLayers) this.add(EntityType.SOURCE_LAYER, SourceLayer.entityOf(layer))
		for (const layer of playlist.outputLayers) this.add(EntityType.OUTPUT_LAYER, OutputLayer.entityOf(layer))
		for (const tTimer of playlist.tTimers) this.add(EntityType.T_TIMER, TTimer.entityOf(tTimer))
		for (const session of playlist.abSessions) this.add(EntityType.AB_SESSION, AbSession.entityOf(session))
		for (const pkg of playlist.packages) this.add(EntityType.PACKAGE, Package.entityOf(pkg))
		this.addAdLibs(playlist.globalAdLibs)
		this.addNotifications(playlist.notifications)
	}

	private addRundown(rundown: RundownJSON): void {
		this.add(EntityType.RUNDOWN, Rundown.entityOf(rundown))
		for (const segment of rundown.segments) this.addSegment(segment)
		this.addNotifications(rundown.notifications)
	}

	private addSegment(segment: SegmentJSON): void {
		this.add(EntityType.SEGMENT, Segment.entityOf(segment))
		for (const part of segment.parts) this.addPart(part)
		this.addNotifications(segment.notifications)
	}

	private addPart(part: PartJSON): void {
		this.add(EntityType.PART, Part.entityOf(part))
		for (const piece of part.pieces) {
			this.add(EntityType.PIECE, Piece.entityOf(piece))
			this.addNotifications(piece.notifications)
		}
		this.addAdLibs(part.adLibs)
		this.addNotifications(part.notifications)
	}

	private addAdLibs(adLibs: AdLibJSON[]): void {
		for (const adLib of adLibs) this.add(EntityType.AD_LIB, AdLib.entityOf(adLib))
	}

	private addNotifications(notifications: NotificationJSON[]): void {
		for (const notification of notifications) this.add(EntityType.NOTIFICATION, Notification.entityOf(notification))
	}

	private add<K extends EntityType>(type: K, entity: Entities[K]): void {
		const entities = this.entities.get(type) ?? []
		entities.push(entity)
		this.entities.set(type, entities)
	}
}
