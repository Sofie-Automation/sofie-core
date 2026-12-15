import { AdLibParent, Entities, EntityType } from './entities.js'
import { EventSource, Unsubscribe } from './eventSource.js'

/**
 * The entity was added or changed. Carries the full current entity.
 * sync: not a change in Sofie, only listening starting or stopping, or the active playlist switching.
 */
export type UpsertOf<TData> = { type: 'upsert'; entity: TData; sync?: boolean }

/** An upsert of one entity type. See UpsertOf. */
export type Upsert<K extends EntityType> = UpsertOf<Entities[K]>

/**
 * The entity was removed. Carries its id and the id of its parent.
 * sync: as for Upsert.
 */
export type Remove<TParents = unknown> = { type: 'remove'; id: string; sync?: boolean } & TParents

export interface GranularEvents {
	[EntityType.PLAYLIST]: [Upsert<EntityType.PLAYLIST> | Remove]
	[EntityType.RUNDOWN]: [Upsert<EntityType.RUNDOWN> | Remove<{ playlistId: string }>]
	[EntityType.SEGMENT]: [Upsert<EntityType.SEGMENT> | Remove<{ rundownId: string }>]
	[EntityType.PART]: [Upsert<EntityType.PART> | Remove<{ segmentId: string }>]
	[EntityType.PIECE]: [Upsert<EntityType.PIECE> | Remove<{ partId: string }>]
	[EntityType.SOURCE_LAYER]: [Upsert<EntityType.SOURCE_LAYER> | Remove<{ playlistId: string }>]
	[EntityType.OUTPUT_LAYER]: [Upsert<EntityType.OUTPUT_LAYER> | Remove<{ playlistId: string }>]
	[EntityType.T_TIMER]: [Upsert<EntityType.T_TIMER> | Remove<{ playlistId: string }>]
	[EntityType.STUDIO]: [Upsert<EntityType.STUDIO> | Remove]
	[EntityType.AD_LIB]: [Upsert<EntityType.AD_LIB> | Remove<{ parent: AdLibParent }>]
	[EntityType.PACKAGE]: [Upsert<EntityType.PACKAGE> | Remove<{ playlistId: string }>]
	[EntityType.BUCKET]: [Upsert<EntityType.BUCKET> | Remove]
	[EntityType.NOTIFICATION]: [Upsert<EntityType.NOTIFICATION> | Remove]
	[EntityType.AB_SESSION]: [Upsert<EntityType.AB_SESSION> | Remove<{ playlistId: string }>]
}

/**
 * A stream of per-entity upserts and removes.
 */
export interface IGranularSource {
	on<K extends EntityType>(topic: K, listener: (...args: GranularEvents[K]) => void): Unsubscribe
}

/** Base for granular sources: they only produce events, the listening side comes from EventSource. */
export abstract class GranularSource extends EventSource<GranularEvents> implements IGranularSource {}
