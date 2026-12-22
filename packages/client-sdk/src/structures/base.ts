import { AnnotationsMap, makeObservable, observableRef, onBecomeObserved, onBecomeUnobserved } from 'mobx'
import type { SofieClient } from '#client-sdk/client/index.js'
import type { ListenOptions, Unsubscribe } from '#client-sdk/contracts/eventSource.js'

/** A structure's data as toJSON writes it: every value with a toJSON method becomes what that returns, as in JSON.stringify. */
export type Serialized<T> = 0 extends 1 & T
	? T
	: T extends { toJSON(): infer R }
		? R
		: T extends (infer U)[]
			? Serialized<U>[]
			: T extends object
				? { [K in keyof T]: Serialized<T[K]> }
				: T

export abstract class Base<T = any, J extends object = object> {
	/** Unique id of this object. */
	public id!: string
	/** The client this object belongs to. */
	public readonly client: SofieClient
	/**
	 * The manager that holds this structure, set by the manager right after creating it.
	 * While a reaction reads a field of this structure, the manager counts as observed, so its entity type stays fetched.
	 */
	public _manager: { _observed(): void; _unobserved(): void } | undefined
	/** The stops of the watches on this structure, run once it's deleted. */
	private readonly _watches = new Set<Unsubscribe>()

	constructor(client: SofieClient) {
		this.client = client
	}

	/**
	 * Makes the structure's data fields observable, so reads of them can be tracked.
	 * Called at the end of every subclass constructor: class fields only exist once the subclass constructor runs.
	 * Each field is observed by reference, because _patch replaces values instead of changing them in place.
	 */
	protected observeFields(): void {
		const annotations: Record<string, typeof observableRef> = {}
		for (const key of this.dataKeys()) annotations[key] = observableRef
		makeObservable(this, annotations as AnnotationsMap<this, never>)

		// A reaction can hold a structure and read only its fields, never going through the manager (e.g. useSofie(structure)).
		for (const key of Object.keys(annotations)) {
			onBecomeObserved(this, key, () => this._manager?._observed())
			onBecomeUnobserved(this, key, () => this._manager?._unobserved())
		}
	}

	/**
	 * The entity a structure's JSON came from: the reverse of _applyData, to load the JSON again.
	 * Every structure overrides it with its own types: TypeScript has no abstract static methods.
	 * @internal
	 */
	static entityOf(this: void, _json: object): object {
		throw new Error('entityOf is only implemented by the structures')
	}

	/**
	 * A plain copy for JSON.stringify: the data fields, with the structures this one contains nested.
	 * Anything else it points to stays an id, so there are no loops.
	 */
	toJSON(): J {
		const json: Record<string, unknown> = {}
		for (const key of this.dataKeys()) json[key] = Base.plain(this[key as keyof this])
		for (const [key, children] of Object.entries<Base[]>(this.contained())) {
			json[key] = children.map((child) => child.toJSON())
		}
		return json as J
	}

	/** The structures this one contains, by name: toJSON nests them. */
	protected contained(): Record<string, Base[]> {
		return {}
	}

	/** The value as plain data, as Serialized describes it: every value in it with a toJSON method becomes what that returns. */
	private static plain(value: unknown): unknown {
		if (value !== null && typeof value === 'object' && 'toJSON' in value && typeof value.toJSON === 'function') {
			return value.toJSON()
		}
		if (Array.isArray(value)) return value.map((item) => Base.plain(item))
		if (value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
			return Object.fromEntries(
				Object.entries<unknown>(value as Record<string, unknown>).map(([key, item]) => [key, Base.plain(item)])
			)
		}
		return value
	}

	/** The names of the data fields: the client and the internal fields aren't data. */
	private dataKeys(): string[] {
		return Object.keys(this).filter((key) => key !== 'client' && !key.startsWith('_'))
	}

	/**
	 * Calls the listener whenever the selected value of this structure changes, as client.watch does.
	 * Stops by itself once the structure is deleted, or once the signal aborts.
	 */
	watch<V>(
		selector: (structure: this) => V,
		listener: (value: V, previous: V) => void,
		options?: ListenOptions
	): Unsubscribe {
		const signal = options?.signal
		if (signal?.aborted) return () => undefined

		const unwatchInClient = this.client.watch(() => selector(this), listener)
		const unwatch = () => {
			unwatchInClient()
			signal?.removeEventListener('abort', unwatch)
			this._watches.delete(unwatch)
		}
		this._watches.add(unwatch)
		signal?.addEventListener('abort', unwatch, { once: true })
		return unwatch
	}

	/** Internal: stops every watch on this structure, once it's deleted. */
	_stopWatches(): void {
		for (const unwatch of [...this._watches]) unwatch()
	}

	/**
	 * A plain copy of the structure as it is now, for the old side of an update event.
	 * Its fields aren't observable and aren't kept up to date.
	 */
	_clone(): this {
		return Object.assign(Object.create(Object.getPrototypeOf(this)), this)
	}

	/**
	 * Internal: applies a server update.
	 * Shared update behaviour goes here, so structures only implement _applyData.
	 */
	_patch(data: T): void {
		this._applyData(data)
	}

	/** Copies the entity's data onto the structure's fields. */
	protected abstract _applyData(data: T): void
}
