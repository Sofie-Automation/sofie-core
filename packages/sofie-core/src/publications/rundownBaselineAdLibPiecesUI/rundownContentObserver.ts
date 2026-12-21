import { createBrandingObservers } from '../lib/branding.js'
import type { RundownId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { ReadonlyDeep } from 'type-fest'
import { logger } from '../../logging.js'
import { type ContentCache, rundownBaselineAdLibPieceFieldSpecifier } from './reactiveContentCache.js'
import { RundownBaselineAdLibPieces } from '../../collections/index.js'
import { waitForAllObserversReady } from '../lib/lib.js'
import type { LiveQueryHandleSync } from '../../lib/lib.js'

export interface UIRundownBaselineAdLibPiecesArgs {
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
		args: ReadonlyDeep<UIRundownBaselineAdLibPiecesArgs>,
		cache: ContentCache
	): Promise<RundownContentObserver> {
		logger.silly(`Creating RundownContentObserver for rundowns "${args.rundownIds.join(',')}"`)

		const observers = await waitForAllObserversReady([
			RundownBaselineAdLibPieces.observeChanges(
				{
					rundownId: { $in: args.rundownIds },
				},
				cache.RundownBaselineAdLibPieces.link(),
				{
					projection: rundownBaselineAdLibPieceFieldSpecifier,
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
