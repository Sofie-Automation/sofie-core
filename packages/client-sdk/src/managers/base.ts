import type EventEmitter from 'eventemitter3'
import { action, compareStructural, createAtom, makeObservable, observable, when, type IAtom } from 'mobx'
import { SofieClient } from '#client-sdk/client/index.js'
import { Base } from '#client-sdk/structures/base.js'
import type { Remove, UpsertOf } from '#client-sdk/contracts/granularSource.js'
import type { Unsubscribe } from '#client-sdk/contracts/eventSource.js'
import type { ClientEvents } from '#client-sdk/client/events.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'

/** The manager above or below this one. Its entity type differs from this manager's, so it isn't typed here. */
type LinkedManager = BaseManager<Base<any>, any>

/** Where an entity's parent is: the manager that holds it, and its id. */
export type ParentRef = { manager: LinkedManager; id: string }

/** One event from a granular source, for a manager of entities of type TData. */
type GranularEvent<TData> = UpsertOf<TData> | Remove

// The registry guarantees that an entity's ancestors are cached whenever the entity is, so parent getters never return undefined.
// Sources don't promise any order, so the managers enforce it:
// a child whose parent isn't cached yet is held back, and removing a parent removes its children first.
// A cached entity that moves to a parent that isn't cached is held back together with its descendants, so none of their data is lost.

export abstract class BaseManager<T extends Base<TData>, TData extends { id: string }> {
	/**
	 * The cached structures by id: read them through get and all.
	 * @internal
	 */
	public readonly cache: Map<string, T> = observable.map<string, T>({}, { deep: false })

	/** Finds an entity's parent. Unset for the top level. */
	private parentOf: ((entity: TData) => ParentRef) | undefined
	/** The managers of the level above: where this level's entities can have their parent. */
	public readonly parents: LinkedManager[] = []
	/** The managers of the level below. */
	private readonly children: LinkedManager[] = []
	/** The last data of every cached entity, so it can be held back again if its parent goes missing. */
	private readonly entities: Map<string, TData> = observable.map<string, TData>({}, { deep: false })
	/**
	 * Entities held back until their parent is cached, by parent manager and parent id.
	 * Kept as the upsert that releases them: sync when held back during a silent change, so they're released silently too.
	 */
	private readonly pending = new Map<LinkedManager, Map<string, Map<string, UpsertOf<TData>>>>()
	/** Reported by every read, so MobX tells this manager when a reaction starts or stops reading it. */
	private readonly observed: IAtom
	/** Starts fetching this level's entities; set by the handler that feeds this manager. */
	private startTracking: (() => Unsubscribe) | undefined
	/** How long to keep fetching after the last reaction stopped reading. */
	private untrackDelayMs = 0
	/** Stops fetching, while this manager fetches because it is observed. */
	private stopTracking: Unsubscribe | undefined
	private untrackTimer: ReturnType<typeof setTimeout> | undefined
	/** How many things observe this manager: its own reads, and every observed field of its structures. */
	private observers = 0
	/**
	 * The client events this level emits. Unset for levels that have none yet.
	 * A level can leave any of the three out; its hook is still called.
	 */
	protected readonly events?: {
		create?: keyof ClientEvents
		update?: keyof ClientEvents
		delete?: keyof ClientEvents
	}

	constructor(
		protected readonly client: SofieClient,
		private readonly StructureCtor: abstract new (client: SofieClient, data: TData, ...args: any[]) => T
	) {
		// The changes come from the managers' own methods, so mark those as actions.
		makeObservable(this, { apply: action, update: action, remove: action, clear: action })
		this.observed = createAtom(
			StructureCtor.name,
			() => this._observed(),
			() => this._unobserved()
		)
	}

	/**
	 * Makes this manager fetch its entities while a reaction (useSofie, client.watch) reads it.
	 * Plain reads outside a reaction don't start anything: they only see what is cached already.
	 */
	public trackWhileObserved(start: () => Unsubscribe, untrackDelayMs: number): void {
		this.startTracking = start
		this.untrackDelayMs = untrackDelayMs
	}

	/**
	 * Creates or updates a cached structure from the gateway's data.
	 * @internal
	 */
	public update(data: TData, ...extraArgs: any[]): T {
		const existing = this.cache.get(data.id)

		if (existing) {
			if (!this.events) {
				existing._patch(data)
				return existing
			}
			const old = existing._clone()
			existing._patch(data)
			if (this.events.update) this.emit(this.events.update, old, existing)
			this.onUpdate(old, existing)
			return existing
		}

		const newInstance = this.createStructure(data, ...extraArgs)
		newInstance._manager = this
		this.cache.set(data.id, newInstance)
		if (this.events) {
			if (this.events.create) this.emit(this.events.create, newInstance)
			this.onCreate(newInstance)
		}

		return newInstance
	}

	/** Builds the structure for a new entity. A level whose structure class is abstract picks the subclass here. */
	protected createStructure(data: TData, ...extraArgs: any[]): T {
		const StructureCtor = this.StructureCtor as new (client: SofieClient, data: TData, ...args: any[]) => T
		return new StructureCtor(this.client, data, ...extraArgs)
	}

	/** Applies one event from a granular source, keeping parents before children. */
	public apply(event: GranularEvent<TData>): void {
		if (event.sync) this.client._silently(() => this.applyChange(event))
		else this.applyChange(event)
	}

	private applyChange(event: GranularEvent<TData>): void {
		if (event.type === 'remove') this.removeWithChildren(event.id)
		else this.upsert(event.entity)
	}

	/** Drops every entity of this level and below, for when this level is no longer fed and would go stale. */
	public clear(): void {
		this.client._silently(() => {
			for (const id of [...this.entities.keys()]) this.removeWithChildren(id)
			this.pending.clear()
		})
	}

	/** The structure with this id, or undefined while it isn't cached. */
	public get(id: string): T | undefined {
		this.observed.reportObserved()
		return this.cache.get(id)
	}

	/**
	 * Removes a cached structure, for when the gateway deletes it.
	 * @internal
	 */
	public remove(id: string): boolean {
		const existing = this.cache.get(id)
		if (!existing) return false

		this.cache.delete(id)
		existing._stopWatches()
		if (this.events) {
			if (this.events.delete) this.emit(this.events.delete, existing)
			this.onDelete(existing)
		}
		return true
	}

	/** Called after a create event, for the events a level derives from it. */
	protected onCreate(_created: T): void {
		// Nothing by default.
	}

	/** Called after an update event, for the events a level derives from it. */
	protected onUpdate(_old: T, _current: T): void {
		// Nothing by default.
	}

	/** Called after a delete event, for the events a level derives from it. */
	protected onDelete(_deleted: T): void {
		// Nothing by default.
	}

	/** Emits one of this level's events on the client. */
	protected emit(event: keyof ClientEvents, ...args: unknown[]): void {
		if (this.client._silenced > 0) return
		// The event names aren't linked to this level's structure type, so TypeScript can't check the arguments against them.
		;(this.client as EventEmitter).emit(event, ...args)
	}

	/**
	 * Resolves with the structure once the LSG has sent the entity, for actions that create one.
	 * Reading it keeps this level tracked while waiting.
	 */
	protected async arrivalOf(id: string, timeoutMs = 10000): Promise<T> {
		try {
			await when(() => this.get(id) !== undefined, { timeout: timeoutMs })
		} catch {
			throw new SofieActionError(
				`${this.StructureCtor.name} ${id} didn't arrive from the LSG within ${timeoutMs}ms`
			)
		}
		const structure = this.cache.get(id)
		if (!structure)
			throw new SofieActionError(`${this.StructureCtor.name} ${id} was removed right after it arrived`)
		return structure
	}

	/** Every cached structure of this type. */
	public all(): T[] {
		this.observed.reportObserved()
		return Array.from(this.cache.values())
	}

	/**
	 * The cached entities under one parent, sorted by rankOf.
	 * The parent manager is only needed where entities can have parents of more than one kind.
	 */
	public childrenOf(parentId: string, parentManager?: LinkedManager): T[] {
		this.observed.reportObserved()
		const children: { rank: number; structure: T }[] = []
		for (const entity of this.entities.values()) {
			const structure = this.cache.get(entity.id)
			const parent = this.parentOf?.(entity)
			if (structure && parent?.id === parentId && (!parentManager || parent.manager === parentManager)) {
				children.push({ rank: this.rankOf(entity), structure })
			}
		}
		return children.sort((a, b) => a.rank - b.rank).map((child) => child.structure)
	}

	/** Where an entity goes among its siblings. Most levels have a rank; a level without one overrides this. */
	protected rankOf(entity: TData): number {
		return (entity as unknown as { rank: number }).rank
	}

	/** Links this manager below another one. Called by the subclass constructor. */
	protected linkToParent(manager: LinkedManager, idKey: keyof TData & string): void {
		this.linkToParents([manager], (entity) => ({ manager, id: String(entity[idKey]) }))
	}

	/**
	 * Links this manager below several others, for entities whose parent can be of more than one kind.
	 * parentOf tells, per entity, which of those managers holds its parent.
	 */
	protected linkToParents(managers: LinkedManager[], parentOf: (entity: TData) => ParentRef): void {
		this.parentOf = parentOf
		this.parents.push(...managers)
		for (const manager of managers) manager.children.push(this as unknown as LinkedManager)
	}

	/**
	 * Something started observing this manager: a reaction reading it, or reading a field of one of its structures.
	 * The first one starts fetching.
	 */
	public _observed(): void {
		if (this.observers++ > 0) return

		// Read again within the delay: keep the fetch that is still running.
		clearTimeout(this.untrackTimer)
		this.untrackTimer = undefined

		// Not while the reaction is still reading: starting can bring data, and a reaction mustn't change what it reads.
		queueMicrotask(() => {
			if (this.stopTracking || !this.startTracking) return
			this.stopTracking = this.startTracking()
		})
	}

	/** Something stopped observing this manager. When the last one stops, fetching stops after the delay. */
	public _unobserved(): void {
		if (--this.observers > 0) return

		// A remount or a route switch reads again soon, so the data isn't dropped and fetched again right away.
		clearTimeout(this.untrackTimer)
		this.untrackTimer = setTimeout(() => {
			this.untrackTimer = undefined
			this.stopTracking?.()
			this.stopTracking = undefined
		}, this.untrackDelayMs)
	}

	private upsert(entity: TData): void {
		// An upsert that changes nothing is skipped, so structures and reactions only hear about real changes.
		// Sources may re-send unchanged entities: the legacy mapper does for every entity it merges from more than one topic.
		if (this.cache.has(entity.id) && compareStructural(this.entities.get(entity.id), entity)) return

		this.forgetPending(entity.id)

		const parent = this.parentOf?.(entity)
		if (parent && !parent.manager.cache.has(parent.id)) {
			this.holdBack(parent, entity)
			return
		}

		this.entities.set(entity.id, entity)
		this.update(entity)
		for (const child of this.children) child.release(this as unknown as LinkedManager, entity.id)
	}

	private holdBack(parent: ParentRef, entity: TData): void {
		// A cached entity whose parent went missing is held back as well, so it never points to nothing.
		if (this.cache.has(entity.id)) this.retract(entity.id)

		let byParentId = this.pending.get(parent.manager)
		if (!byParentId) this.pending.set(parent.manager, (byParentId = new Map()))
		let held = byParentId.get(parent.id)
		if (!held) byParentId.set(parent.id, (held = new Map()))
		held.set(entity.id, { type: 'upsert', entity, sync: this.client._silenced > 0 })
	}

	/** Exposes the entities that were waiting for this parent. */
	private release(manager: LinkedManager, parentId: string): void {
		const held = this.pending.get(manager)?.get(parentId)
		if (!held) return

		this.pending.get(manager)?.delete(parentId)
		for (const event of held.values()) this.apply(event)
	}

	/** Removes the entity's children first, then the entity itself. */
	private removeWithChildren(id: string): void {
		this.forgetPending(id)
		for (const child of this.children) child.removeAllUnder(this as unknown as LinkedManager, id)

		this.entities.delete(id)
		this.remove(id)
	}

	/** Removes every entity under a removed parent, held back ones included. */
	private removeAllUnder(manager: LinkedManager, parentId: string): void {
		const held = this.pending.get(manager)?.get(parentId)
		if (held) {
			this.pending.get(manager)?.delete(parentId)
			for (const id of held.keys()) {
				for (const child of this.children) child.removeAllUnder(this as unknown as LinkedManager, id)
			}
		}

		for (const [id, entity] of this.entities) {
			if (this.isUnder(entity, manager, parentId)) this.removeWithChildren(id)
		}
	}

	/** Takes a cached entity out of the cache, and holds back its descendants instead of removing them. */
	private retract(id: string): void {
		for (const child of this.children) child.holdBackAllUnder(this as unknown as LinkedManager, id)

		this.entities.delete(id)
		this.remove(id)
	}

	/** Holds back every cached entity under a parent that was taken out of the cache. */
	private holdBackAllUnder(manager: LinkedManager, parentId: string): void {
		for (const entity of this.entities.values()) {
			if (this.isUnder(entity, manager, parentId)) this.holdBack({ manager, id: parentId }, entity)
		}
	}

	/** Whether the entity's parent is this one: the same manager, and the same id. */
	private isUnder(entity: TData, manager: LinkedManager, parentId: string): boolean {
		const parent = this.parentOf?.(entity)
		return parent?.manager === manager && parent.id === parentId
	}

	/** Drops a held back entity, e.g. because it arrived again or was removed before its parent came. */
	private forgetPending(id: string): void {
		for (const byParentId of this.pending.values()) {
			for (const [parentId, held] of byParentId) {
				if (held.delete(id) && held.size === 0) byParentId.delete(parentId)
			}
		}
	}
}
