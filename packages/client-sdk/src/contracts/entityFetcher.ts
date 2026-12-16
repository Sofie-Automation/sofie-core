// DRAFT
// The legacy LSG sends everything up front, so nothing needs fetching yet.
// This becomes relevant with the REST API and the granular LSG.

// import { EntityType, PartEntity, PlaylistEntity, RundownEntity, SegmentEntity } from './entities.js'
//
// // A fetched entity with its descendants nested inside it.
// // Every node is a full entity, so it keeps its parent ids.
// // The root needs them for getters like rundown.playlist.
// // The nested children are left out past the depth cutoff.
//
// export type PartTree = PartEntity
//
// export type SegmentTree = SegmentEntity & { parts?: PartTree[] }
//
// export type RundownTree = RundownEntity & { segments?: SegmentTree[] }
//
// export type PlaylistTree = PlaylistEntity & { rundowns?: RundownTree[] }
//
// export interface EntityTrees {
// 	[EntityType.PLAYLIST]: PlaylistTree
// 	[EntityType.RUNDOWN]: RundownTree
// 	[EntityType.SEGMENT]: SegmentTree
// 	[EntityType.PART]: PartTree
// }
//
// export interface FetchOptions {
// 	/**
// 	 * How many levels of descendants to include.
// 	 * 0 returns only the entity itself (e.g. a parent loaded through a getter like segment.rundown).
// 	 * Default: the entire subtree, so accessing children doesn't cause a request per level.
// 	 */
// 	depth?: number
// }
//
// /**
//  * One-off lookups of an entity by id, used to load data on demand.
//  * Implemented from the last LSG snapshot now, and by the REST API later.
//  * The structures hand the nested children down to their managers; keeping it up to date is the stream's job, not the fetcher's.
//  */
// export interface IEntityFetcher {
// 	/** The entity and its descendants up to the given depth, or undefined if the entity is unknown. */
// 	fetch<K extends EntityType>(type: K, id: string, options?: FetchOptions): Promise<EntityTrees[K] | undefined>
// }
