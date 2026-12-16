import EventEmitter from 'eventemitter3'
import { AnnotationsMap, makeObservable, observableRef, onBecomeObserved, onBecomeUnobserved } from 'mobx'
import type { SofieClient } from '#client-sdk/client/index.js'

export abstract class Base<T = any> extends EventEmitter {
	public id!: string
	public readonly client: SofieClient
	/**
	 * The manager that holds this structure, set by the manager right after creating it.
	 * While a reaction reads a field of this structure, the manager counts as observed, so its entity type stays fetched.
	 */
	public _manager: { _observed(): void; _unobserved(): void } | undefined

	constructor(client: SofieClient) {
		super()
		this.client = client
	}

	/**
	 * Makes the structure's data fields observable, so reads of them can be tracked.
	 * Called at the end of every subclass constructor: class fields only exist once the subclass constructor runs.
	 * Each field is observed by reference, because _patch replaces values instead of changing them in place.
	 */
	protected observeFields(): void {
		const annotations: Record<string, typeof observableRef> = {}
		for (const key of Object.keys(this)) {
			// The client and eventemitter3's internals (_events, _eventsCount) aren't data.
			if (key === 'client' || key.startsWith('_')) continue
			annotations[key] = observableRef
		}
		makeObservable(this, annotations as AnnotationsMap<this, never>)

		// A reaction can hold a structure and read only its fields, never going through the manager (e.g. useSofie(structure)).
		for (const key of Object.keys(annotations)) {
			onBecomeObserved(this, key, () => this._manager?._observed())
			onBecomeUnobserved(this, key, () => this._manager?._unobserved())
		}
	}

	/**
	 * A plain copy of the structure as it is now, for the old side of an update event.
	 * Its fields aren't observable and aren't kept up to date.
	 */
	_clone(): this {
		return Object.assign(Object.create(Object.getPrototypeOf(this)), this)
	}

	/**
	 * Internal method used to apply server updates.
	 * Defined as abstract to force implementation.
	 */
	abstract _patch(data: T): void
}
