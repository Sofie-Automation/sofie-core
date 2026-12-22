import { createBrandingObservers } from '../lib/branding.js'
import type { RundownId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { ReadonlyDeep } from 'type-fest'
import { logger } from '../../logging.js'
import { type ContentCache, rundownBaselineAdLibActionFieldSpecifier } from './reactiveContentCache.js'
import { RundownBaselineAdLibActions } from '../../collections/index.js'
import { waitForAllObserversReady } from '../lib/lib.js'
import type { LiveQueryHandleSync } from '../../lib/lib.js'

export interface UIRundownBaselineAdLibActionsArgs {
	readonly rundownIds: RundownId[]
}

export class RundownContentObserver {
	readonly #cache: ContentCache
	readonly #observers: LiveQueryHandleSync[]

	private constructor(cache: ContentCache, observers: LiveQueryHandleSync[]) {
		this.#cache = cache

		this.#observers = observers
	}

	static async create(
		args: ReadonlyDeep<UIRundownBaselineAdLibActionsArgs>,
		cache: ContentCache
	): Promise<RundownContentObserver> {
		logger.silly(`Creating RundownContentObserver for rundowns "${args.rundownIds.join(',')}"`)

		const observers = await waitForAllObserversReady([
			RundownBaselineAdLibActions.observeChanges(
				{
					rundownId: { $in: args.rundownIds as RundownId[] },
				},
				cache.RundownBaselineAdLibActions.link(),
				{
					projection: rundownBaselineAdLibActionFieldSpecifier,
				}
			),
			...createBrandingObservers(args.rundownIds, cache),
		])

		return new RundownContentObserver(cache, observers)
	}

	public get cache(): ContentCache {
		return this.#cache
	}

	public dispose = (): void => {
		this.#observers.forEach((observer) => observer.stop())
	}
}
