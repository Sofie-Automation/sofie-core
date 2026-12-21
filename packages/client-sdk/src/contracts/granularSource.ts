import { Entities, EntityType } from './entities.js'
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
	[EntityType.STUDIO]: [Upsert<EntityType.STUDIO> | Remove]
}

/**
 * A stream of per-entity upserts and removes.
 */
export interface IGranularSource {
	on<K extends EntityType>(topic: K, listener: (...args: GranularEvents[K]) => void): Unsubscribe
}

/** Base for granular sources: they only produce events, the listening side comes from EventSource. */
export abstract class GranularSource extends EventSource<GranularEvents> implements IGranularSource {}
