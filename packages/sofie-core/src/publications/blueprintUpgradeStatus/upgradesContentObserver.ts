import { logger } from '../../logging.js'
import {
	blueprintFieldSpecifier,
	type ContentCache,
	coreSystemFieldsSpecifier,
	showStyleFieldSpecifier,
	studioFieldSpecifier,
} from './reactiveContentCache.js'
import { Blueprints, CoreSystem, ShowStyleBases, Studios } from '../../collections/index.js'
import { waitForAllObserversReady } from '../lib/lib.js'
import type { LiveQueryHandleSync } from '../../lib/lib.js'

export class UpgradesContentObserver {
	readonly #cache: ContentCache
	readonly #observers: LiveQueryHandleSync[]

	constructor(cache: ContentCache, observers: LiveQueryHandleSync[]) {
		this.#cache = cache
		this.#observers = observers
	}

	static async create(cache: ContentCache): Promise<UpgradesContentObserver> {
		logger.silly(`Creating UpgradesContentObserver`)

		const observers = await waitForAllObserversReady([
			CoreSystem.observeChanges({}, cache.CoreSystem.link(), {
				projection: coreSystemFieldsSpecifier,
			}),
			Studios.observeChanges({}, cache.Studios.link(), {
				projection: studioFieldSpecifier,
			}),
			ShowStyleBases.observeChanges({}, cache.ShowStyleBases.link(), {
				projection: showStyleFieldSpecifier,
			}),
			Blueprints.observeChanges({}, cache.Blueprints.link(), {
				projection: blueprintFieldSpecifier,
			}),
		])

		return new UpgradesContentObserver(cache, observers)
	}

	public get cache(): ContentCache {
		return this.#cache
	}

	public stop = (): void => {
		this.#observers.forEach((observer) => observer.stop())
	}
}
