import { Entities, EntityType } from '#client-sdk/contracts/entities.js'
import type { Snapshot } from './snapshot.js'

// One mapper per level of the resolved playlist.
// Each one adds its own entities to the snapshot, and hands their children, with their parent id, to the mapper of the level below.

export abstract class EntityMapper<K extends EntityType, TRaw, TParent extends object> {
	constructor(private readonly type: K) {}

	/** Adds every given entity to the snapshot, then hands its children down. */
	mapAll(raws: TRaw[], parent: TParent, snapshot: Snapshot): void {
		for (const raw of raws) {
			const entity = this.toEntity(raw, parent)
			snapshot.add(this.type, entity, parent)
			this.mapChildren(raw, entity, snapshot)
		}
	}

	/** The flat entity: the raw data without its children, plus its parent id. */
	protected abstract toEntity(raw: TRaw, parent: TParent): Entities[K]

	/** Hands the children of one entity to the mapper of the level below. */
	protected mapChildren(_raw: TRaw, _entity: Entities[K], _snapshot: Snapshot): void {
		// Nothing by default: the lowest level has no children.
	}
}
