import type { ProtectedString } from '@sofie-automation/corelib/dist/protectedString'
import type { InMemoryMongoCollection } from '@sofie-automation/corelib/dist/memoryCollection/index'
import { SofieError } from '@sofie-automation/corelib/dist/error'
import type { CustomPublish, CustomPublishChanges } from './publish'
import { createChildAbort, runOnAbort } from '../observerLifetime'

/**
 * A {@link CustomPublish} which applies what it receives to an in-memory collection, rather than
 * sending it to a DDP subscriber.
 *
 * This lets one publication consume another in-process: the consumer becomes an ordinary subscriber
 * of the upstream publication, so it shares the same optimized observer as any DDP subscribers
 * (nothing is computed twice) and sees exactly the documents they see.
 */
export class CustomPublishToCollection<TDoc extends { _id: ProtectedString<any> }> implements CustomPublish<TDoc> {
	readonly #collection: InMemoryMongoCollection<TDoc>
	readonly #applyChange: ReturnType<InMemoryMongoCollection<TDoc>['link']>
	readonly #onChanged: (() => void) | undefined

	#isReady = false

	readonly #whenReady = Promise.withResolvers<void>()

	/**
	 * @param collection The collection to maintain. It is owned by this receiver: it is cleared on
	 * init, and must not be written to from anywhere else while `signal` is live.
	 * @param signal The lifetime of the subscription. Once it aborts, the collection is no longer written to
	 * @param onChanged Called once after each batch is applied (not once per document)
	 */
	constructor(
		collection: InMemoryMongoCollection<TDoc>,
		readonly signal: AbortSignal,
		onChanged?: () => void
	) {
		this.#collection = collection
		// `link` already implements the DDP field semantics these changes use, including unsetting
		// fields whose value is `undefined`
		this.#applyChange = collection.link()
		this.#onChanged = onChanged

		// Nothing more is coming, so anything waiting on the initial documents must not hang
		runOnAbort(signal, () => this.#whenReady.resolve())
	}

	get isReady(): boolean {
		return this.#isReady
	}

	/**
	 * Resolves once the initial documents have been received, or `signal` aborts.
	 *
	 * A subscriber joining an observer that is already running is given its documents on the next
	 * update run rather than synchronously, so a consumer that did not wait would compute once from
	 * an empty collection before the real data arrived.
	 */
	get whenReady(): Promise<void> {
		return this.#whenReady.promise
	}

	onStop(callback: () => void): void {
		runOnAbort(this.signal, callback)
	}

	init(docs: TDoc[]): void {
		if (this.#isReady) throw new SofieError(500, 'CustomPublishToCollection has already been initialised')
		if (this.signal.aborted) return

		this.#collection.remove({})
		for (const doc of docs) {
			this.#applyChange.added(doc._id, doc)
		}

		this.#isReady = true
		this.#whenReady.resolve()
		this.#onChanged?.()
	}

	changed(changes: CustomPublishChanges<TDoc>): void {
		if (!this.#isReady) throw new SofieError(500, 'CustomPublishToCollection has not been initialised')
		if (this.signal.aborted) return

		// Same order as the DDP receiver, so that both see the same intermediate states
		for (const id of changes.removed) {
			this.#applyChange.removed(id)
		}
		for (const doc of changes.added) {
			this.#applyChange.added(doc._id, doc)
		}
		for (const doc of changes.changed) {
			this.#applyChange.changed(doc._id, doc)
		}

		this.#onChanged?.()
	}
}

/**
 * Subscribe to a custom publication in-process, maintaining its documents in the given collection
 * for the lifetime of `signal`.
 *
 * This is the custom-publication counterpart to `SomeCollection.observeChanges(..., cache.X.link())`,
 * with the same lifetime semantics: aborting `signal` unsubscribes, aborting it during setup resolves
 * without leaving a subscription running, and a rejection means nothing was left running.
 *
 * @param collection The collection to maintain. Owned by this observer - see {@link CustomPublishToCollection}
 * @param setUpObserver Subscribes the given receiver to the upstream publication. Typically calls
 * `setUpCollectionOptimizedObserver`/`setUpOptimizedObserverArray` with the same identifier the
 * publication itself uses, so the observer is shared with its DDP subscribers.
 * @param signal The lifetime of the subscription
 * @param onChanged Called once after each batch of changes is applied
 */
export async function observeCustomPublication<TDoc extends { _id: ProtectedString<any> }>(
	collection: InMemoryMongoCollection<TDoc>,
	setUpObserver: (receiver: CustomPublish<TDoc>) => Promise<void>,
	signal: AbortSignal,
	onChanged?: () => void
): Promise<void> {
	if (signal.aborted) return

	// A scope of its own, so that a subscription which fails partway through setup can be released
	const scope = createChildAbort(signal)
	const receiver = new CustomPublishToCollection(collection, scope.signal, onChanged)

	try {
		await setUpObserver(receiver)

		// Like a Mongo observer, this resolves with the collection already populated
		await receiver.whenReady
	} catch (e) {
		// The upstream rejects when its only subscriber leaves during setup, which is not a failure here
		if (signal.aborted) return

		scope.abort()
		throw e
	}
}
