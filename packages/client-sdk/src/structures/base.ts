import { AnnotationsMap, makeObservable, observableRef, onBecomeObserved, onBecomeUnobserved } from 'mobx'
import type { SofieClient } from '#client-sdk/client/index.js'
import type { Unsubscribe } from '#client-sdk/contracts/eventSource.js'

export abstract class Base<T = any> {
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
		for (const key of Object.keys(this)) {
			// The client and the internal fields aren't data.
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
	 * Calls the listener whenever the selected value of this structure changes, as client.watch does.
	 * Stops by itself once the structure is deleted.
	 */
	watch<V>(selector: (structure: this) => V, listener: (value: V, previous: V) => void): Unsubscribe {
		const stopWatching = this.client.watch(() => selector(this), listener)
		const stop = () => {
			stopWatching()
			this._watches.delete(stop)
		}
		this._watches.add(stop)
		return stop
	}

	/** Internal: stops every watch on this structure, once it's deleted. */
	_stopWatches(): void {
		for (const stop of [...this._watches]) stop()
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
