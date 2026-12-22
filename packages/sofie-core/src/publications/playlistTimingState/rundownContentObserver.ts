import type {
	PartInstanceId,
	RundownId,
	RundownPlaylistActivationId,
	RundownPlaylistId,
	ShowStyleBaseId,
	StudioId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import { logger } from '../../logging.js'
import {
	type ContentCache,
	freezeFramePieceInstanceFieldSpecifier,
	rundownFieldSpecifier,
	rundownPlaylistFieldSpecifier,
	segmentFieldSpecifier,
	type StudioFields,
	studioFieldSpecifier,
	type StudioSettingsDoc,
} from './reactiveContentCache.js'
import {
	PieceInstances,
	RundownPlaylists,
	Rundowns,
	Segments,
	ShowStyleBases,
	Studios,
} from '../../collections/index.js'
import { waitForAllObserversReady } from '../lib/lib.js'
import type { DBStudio } from '@sofie-automation/corelib/dist/dataModel/Studio'
import { applyAndValidateOverrides } from '@sofie-automation/corelib/dist/settings/objectWithOverrides'
import type { LiveQueryHandleSync } from '../../lib/lib.js'
import { observeUIParts } from '../partsUI/publication.js'
import { observeUIPartInstances } from '../partInstancesUI/publication.js'
import { PromiseDebounce } from '../lib/PromiseDebounce.js'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import { equivalentArrays } from '@sofie-automation/shared-lib/dist/lib/lib'
import { ReactiveMongoObserverGroup, type ReactiveMongoObserverGroupHandle } from '../lib/observerGroup.js'
import _ from 'underscore'

const ACTIVATION_DEBOUNCE = 20

function convertStudioSettingsDoc(doc: Pick<DBStudio, StudioFields>): StudioSettingsDoc {
	return {
		_id: doc._id,
		settings: applyAndValidateOverrides(doc.settingsWithOverrides).obj,
	}
}

export class RundownContentObserver {
	readonly #cache: ContentCache
	readonly #observers: LiveQueryHandleSync[]
	readonly #partInstancesObserver: PartInstancesForActivationObserver
	readonly #freezeFrameInputsObserver: FreezeFrameInputsObserver

	private constructor(
		cache: ContentCache,
		observers: LiveQueryHandleSync[],
		partInstancesObserver: PartInstancesForActivationObserver,
		freezeFrameInputsObserver: FreezeFrameInputsObserver
	) {
		this.#cache = cache
		this.#observers = observers
		this.#partInstancesObserver = partInstancesObserver
		this.#freezeFrameInputsObserver = freezeFrameInputsObserver
	}

	static async create(
		studioId: StudioId,
		playlistId: RundownPlaylistId,
		rundownIds: RundownId[],
		cache: ContentCache,
		onChanged: () => void
	): Promise<RundownContentObserver> {
		logger.silly(`Creating RundownContentObserver for rundowns "${rundownIds.join(',')}"`)

		// PartInstances are published per playlist activation, so the subscription has to follow it
		const partInstancesObserver = new PartInstancesForActivationObserver(cache, onChanged)
		// The freeze-frame of the on-air part needs its PieceInstances and the source layers of its show style
		const freezeFrameInputsObserver = await FreezeFrameInputsObserver.create(rundownIds, cache)

		const observers = await waitForAllObserversReady([
			Studios.observe(
				{
					_id: studioId,
				},
				{
					added: (doc) => {
						cache.StudioSettings.replace(convertStudioSettingsDoc(doc))
					},
					changed: (doc) => {
						cache.StudioSettings.replace(convertStudioSettingsDoc(doc))
					},
					removed: (doc) => {
						cache.StudioSettings.remove(doc._id)
					},
				},
				{
					projection: studioFieldSpecifier,
				}
			),
			RundownPlaylists.observe(
				{
					_id: playlistId,
				},
				{
					added: (doc) => {
						cache.RundownPlaylists.replace(doc)
						partInstancesObserver.setActivation(doc.activationId)
						freezeFrameInputsObserver.setOnAirPartInstance(doc.currentPartInfo?.partInstanceId)
					},
					changed: (doc) => {
						cache.RundownPlaylists.replace(doc)
						partInstancesObserver.setActivation(doc.activationId)
						freezeFrameInputsObserver.setOnAirPartInstance(doc.currentPartInfo?.partInstanceId)
					},
					removed: (doc) => {
						cache.RundownPlaylists.remove(doc._id)
						partInstancesObserver.setActivation(undefined)
						freezeFrameInputsObserver.setOnAirPartInstance(undefined)
					},
				},
				{
					projection: rundownPlaylistFieldSpecifier,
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
			// The Parts and PartInstances are taken from the UI publications rather than the
			// collections, because those are the ones the UI shows. A QuickLoop with
			// forced auto-next rewrites expectedDuration there, so reading the raw collections would
			// produce different numbers to the ones on screen.
			observeUIParts(playlistId, cache.Parts, onChanged),
		])

		return new RundownContentObserver(cache, observers, partInstancesObserver, freezeFrameInputsObserver)
	}

	public get cache(): ContentCache {
		return this.#cache
	}

	public dispose = (): void => {
		this.#partInstancesObserver.dispose()
		this.#freezeFrameInputsObserver.dispose()
		this.#observers.forEach((observer) => observer.stop())
	}
}

/**
 * Maintains the cache's PartInstances from the UI PartInstances publication, resubscribing when the
 * playlist activation changes and holding none while the playlist is inactive.
 */
export class PartInstancesForActivationObserver {
	readonly #cache: ContentCache
	readonly #onChanged: () => void

	#activationId: RundownPlaylistActivationId | undefined
	#observer: LiveQueryHandleSync | undefined
	#disposed = false

	readonly #resubscribe = new PromiseDebounce(async () => {
		try {
			this.#observer?.stop()
			this.#observer = undefined
			this.#cache.PartInstances.remove({})

			if (this.#disposed || !this.#activationId) {
				this.#onChanged()
				return
			}

			this.#observer = await observeUIPartInstances(
				this.#activationId,
				this.#cache.PartInstances,
				this.#onChanged
			)

			if (this.#disposed) {
				this.#observer.stop()
				this.#observer = undefined
			}
		} catch (e) {
			logger.error(`Error in PartInstancesForActivationObserver: ${stringifyError(e)}`)
		}
	}, ACTIVATION_DEBOUNCE)

	constructor(cache: ContentCache, onChanged: () => void) {
		this.#cache = cache
		this.#onChanged = onChanged
	}

	setActivation(activationId: RundownPlaylistActivationId | undefined): void {
		if (this.#activationId === activationId) return
		this.#activationId = activationId

		this.#resubscribe.trigger()
	}

	dispose(): void {
		this.#disposed = true
		this.#resubscribe.cancelWaiting()
		this.#observer?.stop()
		this.#observer = undefined
	}
}

const FREEZE_FRAME_INPUTS_DEBOUNCE = 20

/**
 * Maintains what the freeze-frame of the on-air part is calculated from: the PieceInstances of the on-air
 * PartInstance, and the source layers of the show styles of the rundowns. Each follows what it depends on: the
 * PieceInstances follow the on-air PartInstance, and the source layers follow the show styles of the rundowns.
 */
export class FreezeFrameInputsObserver {
	readonly #cache: ContentCache
	#rundownsObserver: LiveQueryHandleSync | undefined
	#showStyleObserver!: ReactiveMongoObserverGroupHandle
	#pieceInstancesObserver!: ReactiveMongoObserverGroupHandle

	#showStyleBaseIds: ShowStyleBaseId[] = []
	#onAirPartInstanceId: PartInstanceId | undefined
	#disposed = false

	private constructor(cache: ContentCache) {
		this.#cache = cache
	}

	static async create(rundownIds: RundownId[], cache: ContentCache): Promise<FreezeFrameInputsObserver> {
		const observer = new FreezeFrameInputsObserver(cache)

		observer.#showStyleObserver = await ReactiveMongoObserverGroup(
			`playlistTimingState.showStyleBaseIds: ${rundownIds.join(', ')}`,
			async () => {
				cache.ShowStyleSourceLayers.remove({})
				return [
					ShowStyleBases.observe(
						// restarted every time that the ids change
						{ _id: { $in: observer.#showStyleBaseIds } },
						{
							added: (doc) => {
								cache.ShowStyleSourceLayers.replace({
									_id: doc._id,
									sourceLayers: applyAndValidateOverrides(doc.sourceLayersWithOverrides).obj,
								})
							},
							changed: (doc) => {
								cache.ShowStyleSourceLayers.replace({
									_id: doc._id,
									sourceLayers: applyAndValidateOverrides(doc.sourceLayersWithOverrides).obj,
								})
							},
							removed: (doc) => {
								cache.ShowStyleSourceLayers.remove(doc._id)
							},
						},
						{ projection: { _id: 1, sourceLayersWithOverrides: 1 } }
					),
				]
			}
		)

		observer.#pieceInstancesObserver = await ReactiveMongoObserverGroup(
			`playlistTimingState.onAirPieceInstances: ${rundownIds.join(', ')}`,
			async () => {
				cache.PieceInstances.remove({})
				const partInstanceId = observer.#onAirPartInstanceId
				if (!partInstanceId) return []
				return [
					PieceInstances.observeChanges(
						// restarted every time that the on-air PartInstance changes
						{ partInstanceId, reset: { $ne: true } },
						cache.PieceInstances.link(),
						{ projection: freezeFramePieceInstanceFieldSpecifier }
					),
				]
			}
		)

		try {
			observer.#rundownsObserver = await Rundowns.observeChanges(
				{ _id: { $in: rundownIds } },
				cache.Rundowns.link(() => observer.#updateShowStyleBaseIds()),
				{ projection: rundownFieldSpecifier }
			)
		} catch (e) {
			observer.dispose()
			throw e
		}

		return observer
	}

	/** Follow the PieceInstances of this PartInstance, or of none */
	setOnAirPartInstance(partInstanceId: PartInstanceId | undefined): void {
		if (this.#disposed || this.#onAirPartInstanceId === partInstanceId) return
		this.#onAirPartInstanceId = partInstanceId
		this.#pieceInstancesObserver.restart()
	}

	readonly #updateShowStyleBaseIds = _.debounce(() => {
		if (this.#disposed) return

		const showStyleBaseIds = _.uniq(this.#cache.Rundowns.findFetch({}).map((rundown) => rundown.showStyleBaseId))
		if (equivalentArrays(showStyleBaseIds, this.#showStyleBaseIds)) return

		this.#showStyleBaseIds = showStyleBaseIds
		this.#showStyleObserver.restart()
	}, FREEZE_FRAME_INPUTS_DEBOUNCE)

	dispose(): void {
		this.#disposed = true
		this.#updateShowStyleBaseIds.cancel()
		this.#rundownsObserver?.stop()
		this.#showStyleObserver?.stop()?.catch((e) => logger.error(`Error stopping an observer: ${stringifyError(e)}`))
		this.#pieceInstancesObserver
			?.stop()
			?.catch((e) => logger.error(`Error stopping an observer: ${stringifyError(e)}`))
	}
}
