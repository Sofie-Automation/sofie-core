import type { RundownId, StudioId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { DBNotificationTargetType } from '@sofie-automation/corelib/dist/dataModel/Notifications'
import { logger } from '../../logging.js'
import {
	type ContentCache,
	partFieldSpecifier,
	partInstanceFieldSpecifier,
	rundownFieldSpecifier,
	segmentFieldSpecifier,
} from './reactiveContentCache.js'
import { Notifications, PartInstances, Parts, Rundowns, Segments } from '../../collections/index.js'
import { waitForAllObserversReady } from '../lib/lib.js'
import type { LiveQueryHandleSync } from '../../lib/lib.js'

export class RundownContentObserver {
	readonly #observers: LiveQueryHandleSync[]
	readonly #cache: ContentCache

	private constructor(cache: ContentCache, observers: LiveQueryHandleSync[]) {
		this.#cache = cache
		this.#observers = observers
	}

	static async create(
		studioId: StudioId,
		rundownIds: RundownId[],
		cache: ContentCache
	): Promise<RundownContentObserver> {
		logger.silly(`Creating RundownContentObserver for rundowns "${rundownIds.join(',')}"`)

		const observers = await waitForAllObserversReady([
			Rundowns.observeChanges(
				{
					_id: {
						$in: rundownIds,
					},
				},
				cache.Rundowns.link(),
				{
					projection: rundownFieldSpecifier,
				}
			),
			Segments.observeChanges(
				{
					rundownId: {
						$in: rundownIds,
					},
				},
				cache.Segments.link(),
				{
					projection: segmentFieldSpecifier,
				}
			),
			Parts.observeChanges(
				{
					rundownId: {
						$in: rundownIds,
					},
				},
				cache.Parts.link(),
				{
					projection: partFieldSpecifier,
				}
			),
			PartInstances.observeChanges(
				{
					rundownId: { $in: rundownIds },
					reset: { $ne: true },
				},
				cache.PartInstances.link(),
				{ projection: partInstanceFieldSpecifier }
			),
			Notifications.observeChanges(
				{
					'relatedTo.studioId': studioId,
					'relatedTo.rundownId': { $in: rundownIds },
					'relatedTo.type': {
						$in: [DBNotificationTargetType.PARTINSTANCE, DBNotificationTargetType.PIECEINSTANCE],
					},
				},
				cache.Notifications.link()
			),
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
