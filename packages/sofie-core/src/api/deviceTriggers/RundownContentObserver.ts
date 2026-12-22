import type { RundownId, RundownPlaylistId, ShowStyleBaseId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import {
	PartInstances,
	Parts,
	RundownBaselineAdLibActions,
	RundownBaselineAdLibPieces,
	RundownPlaylists,
	Rundowns,
	AdLibActions,
	AdLibPieces,
	Segments,
	ShowStyleBases,
	TriggeredActions,
} from '../../collections/index.js'
import { logger } from '../../logging.js'
import {
	adLibActionFieldSpecifier,
	adLibPieceFieldSpecifier,
	type ContentCache,
	createReactiveContentCache,
	partFieldSpecifier,
	partInstanceFieldSpecifier,
	rundownFieldSpecifier,
	rundownPlaylistFieldSpecifier,
	segmentFieldSpecifier,
} from './reactiveContentCache.js'
import { waitForAllObserversReady } from '../../publications/lib/lib.js'
import type { LiveQueryHandleSync } from '../../lib/lib.js'

const REACTIVITY_DEBOUNCE = 20

type ChangedHandler = (cache: ContentCache) => () => void

export class RundownContentObserver {
	#observers: LiveQueryHandleSync[] = []
	#cache: ContentCache
	#cancelCache: () => void
	#cleanup: (() => void) | undefined
	#disposed = false

	private constructor(onChanged: ChangedHandler) {
		const { cache, cancel: cancelCache } = createReactiveContentCache(() => {
			if (this.#disposed) {
				this.#cleanup?.()
				return
			}
			this.#cleanup = onChanged(cache)
		}, REACTIVITY_DEBOUNCE)

		this.#cache = cache
		this.#cancelCache = cancelCache
	}

	static async create(
		rundownPlaylistId: RundownPlaylistId,
		showStyleBaseId: ShowStyleBaseId,
		rundownIds: RundownId[],
		onChanged: ChangedHandler
	): Promise<RundownContentObserver> {
		logger.silly(`Creating RundownContentObserver for playlist "${rundownPlaylistId}"`)

		const observer = new RundownContentObserver(onChanged)

		await observer.initObservers(rundownPlaylistId, showStyleBaseId, rundownIds)

		return observer
	}

	private async initObservers(
		rundownPlaylistId: RundownPlaylistId,
		showStyleBaseId: ShowStyleBaseId,
		rundownIds: RundownId[]
	) {
		this.#observers = await waitForAllObserversReady([
			RundownPlaylists.observeChanges(rundownPlaylistId, this.#cache.RundownPlaylists.link(), {
				projection: rundownPlaylistFieldSpecifier,
			}),
			Rundowns.observeChanges(
				{
					_id: {
						$in: rundownIds,
					},
				},
				this.#cache.Rundowns.link(),
				{
					projection: rundownFieldSpecifier,
				}
			),
			ShowStyleBases.observeChanges(showStyleBaseId, this.#cache.ShowStyleBases.link()),
			TriggeredActions.observeChanges(
				{
					showStyleBaseId: {
						$in: [showStyleBaseId, null],
					},
				},
				this.#cache.TriggeredActions.link()
			),
			Segments.observeChanges(
				{
					rundownId: {
						$in: rundownIds,
					},
				},
				this.#cache.Segments.link(),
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
				this.#cache.Parts.link(),
				{
					projection: partFieldSpecifier,
				}
			),
			PartInstances.observeChanges(
				{
					rundownId: {
						$in: rundownIds,
					},
					reset: {
						$ne: true,
					},
				},
				this.#cache.PartInstances.link(),
				{
					projection: partInstanceFieldSpecifier,
				}
			),
			RundownBaselineAdLibActions.observeChanges(
				{
					rundownId: {
						$in: rundownIds,
					},
				},
				this.#cache.RundownBaselineAdLibActions.link(),
				{
					projection: adLibActionFieldSpecifier,
				}
			),
			RundownBaselineAdLibPieces.observeChanges(
				{
					rundownId: {
						$in: rundownIds,
					},
				},
				this.#cache.RundownBaselineAdLibPieces.link(),
				{
					projection: adLibPieceFieldSpecifier,
				}
			),
			AdLibActions.observeChanges(
				{
					rundownId: {
						$in: rundownIds,
					},
				},
				this.#cache.AdLibActions.link(),
				{
					projection: adLibActionFieldSpecifier,
				}
			),
			AdLibPieces.observeChanges(
				{
					rundownId: {
						$in: rundownIds,
					},
				},
				this.#cache.AdLibPieces.link(),
				{
					projection: adLibPieceFieldSpecifier,
				}
			),
		])
	}

	public get cache(): ContentCache {
		return this.#cache
	}

	public stop = (): void => {
		this.#disposed = true
		this.#cancelCache()
		this.#observers.forEach((observer) => observer.stop())
		this.#cleanup?.()
		this.#cleanup = undefined
	}
}
