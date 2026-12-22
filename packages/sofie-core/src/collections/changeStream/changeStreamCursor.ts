import type { ProtectedString } from '@sofie-automation/corelib/dist/protectedString'
import type {
	MongoQuery,
	MongoFieldSpecifier,
	ObserveChangesOptions,
	ObserveCallbacks,
	ObserveChangesCallbacks,
} from '@sofie-automation/corelib/dist/mongo'
import type { PromisifyCallbacks } from '@sofie-automation/shared-lib/dist/lib/types'
import {
	observeChangesViaChangeStream,
	observeViaChangeStream,
	type ObserveMultiplexerDeps,
} from './observeMultiplexer.js'
import type { ObserveViewShape } from '@sofie-automation/corelib/dist/memoryCollection/observeView'
import type { MinimalMongoCursor } from '../collection.js'
import type { LiveQueryHandleSync } from '../../lib/lib.js'

export interface ChangeStreamCursorConfig<TDoc extends { _id: ProtectedString<any> }> {
	collectionName: string
	selector: MongoQuery<TDoc>
	projection: MongoFieldSpecifier<TDoc> | undefined
	/** Cursor shaping (sort/skip/limit) applied to the published window; `undefined` = no window. */
	shape: ObserveViewShape<TDoc> | undefined
	/** Build the deps for an observe multiplexer over this cursor's query */
	makeDeps: () => ObserveMultiplexerDeps<TDoc>
}

/**
 * A lazy "watcher" returned by `findWithCursor`. It exposes the async cursor methods the codebase uses
 * (`fetchAsync`/`countAsync`/`observeChangesAsync`/`observeAsync`) plus a plain `collectionName`.
 *
 * Observing goes through the shared change-stream multiplexer, so identical queries are de-duplicated.
 */
export class ChangeStreamCursor<TDoc extends { _id: ProtectedString<any> }> implements MinimalMongoCursor<TDoc> {
	readonly collectionName: string
	readonly #config: ChangeStreamCursorConfig<TDoc>

	constructor(config: ChangeStreamCursorConfig<TDoc>) {
		this.#config = config
		this.collectionName = config.collectionName
	}

	async observeChangesAsync(
		callbacks: PromisifyCallbacks<ObserveChangesCallbacks<TDoc>>,
		options?: ObserveChangesOptions
	): Promise<LiveQueryHandleSync> {
		const abort = new AbortController()

		try {
			await observeChangesViaChangeStream(
				this.#config.collectionName,
				this.#config.selector,
				this.#config.projection,
				this.#config.shape,
				callbacks,
				abort.signal,
				!!options?.nonMutatingCallbacks,
				this.#config.makeDeps
			)
		} catch (e) {
			abort.abort() // Ensure everything on the signal gets terminated
			throw e
		}

		return {
			stop: () => {
				abort.abort()
			},
		}
	}

	async observeAsync(callbacks: PromisifyCallbacks<ObserveCallbacks<TDoc>>): Promise<LiveQueryHandleSync> {
		const abort = new AbortController()

		try {
			await observeViaChangeStream(
				this.#config.collectionName,
				this.#config.selector,
				this.#config.projection,
				this.#config.shape,
				callbacks,
				abort.signal,
				false,
				this.#config.makeDeps
			)
		} catch (e) {
			abort.abort() // Ensure everything on the signal gets terminated
			throw e
		}

		return {
			stop: () => {
				abort.abort()
			},
		}
	}
}
