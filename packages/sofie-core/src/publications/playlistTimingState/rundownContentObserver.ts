import {
	PartInstanceId,
	RundownId,
	RundownPlaylistActivationId,
	RundownPlaylistId,
	ShowStyleBaseId,
	StudioId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import { logger } from '../../logging'
import {
	ContentCache,
	freezeFramePieceInstanceFieldSpecifier,
	rundownFieldSpecifier,
	rundownPlaylistFieldSpecifier,
	segmentFieldSpecifier,
	StudioFields,
	studioFieldSpecifier,
	StudioSettingsDoc,
} from './reactiveContentCache'
import { PieceInstances, RundownPlaylists, Rundowns, Segments, ShowStyleBases, Studios } from '../../collections'
import { DBStudio } from '@sofie-automation/corelib/dist/dataModel/Studio'
import { applyAndValidateOverrides } from '@sofie-automation/corelib/dist/settings/objectWithOverrides'
import { AbortScope, createChildAbort } from '../../lib/observerLifetime'
import { createDebounce, Debounced } from '../../lib/debounce'
import { observeUIParts } from '../partsUI/publication'
import { observeUIPartInstances } from '../partInstancesUI/publication'
import { PromiseDebounce } from '../lib/PromiseDebounce'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import { equivalentArrays } from '@sofie-automation/shared-lib/dist/lib/lib'
import { ReactiveObserverGroup, reactiveObserverGroup } from '../lib/observerGroup'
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

	private constructor(cache: ContentCache) {
		this.#cache = cache
	}

	static async create(
		studioId: StudioId,
		playlistId: RundownPlaylistId,
		rundownIds: RundownId[],
		cache: ContentCache,
		signal: AbortSignal,
		onChanged: () => void
	): Promise<RundownContentObserver> {
		logger.silly(`Creating RundownContentObserver for rundowns "${rundownIds.join(',')}"`)

		// PartInstances are published per playlist activation, so the subscription has to follow it
		const partInstancesObserver = new PartInstancesForActivationObserver(cache, signal, onChanged)
		// The freeze-frame of the on-air part needs its PieceInstances and the source layers of its show style
		const freezeFrameInputsObserver = await FreezeFrameInputsObserver.create(rundownIds, cache, signal)

		await Promise.all([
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
					signal,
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
					signal,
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
					signal,
				}
			),
			// The Parts and PartInstances are taken from the UI publications rather than the
			// collections, because those are the ones the UI shows. A QuickLoop with
			// forced auto-next rewrites expectedDuration there, so reading the raw collections would
			// produce different numbers to the ones on screen.
			observeUIParts(playlistId, cache.Parts, signal, onChanged),
		])

		return new RundownContentObserver(cache)
	}

	public get cache(): ContentCache {
		return this.#cache
	}
}

/**
 * Maintains the cache's PartInstances from the UI PartInstances publication, resubscribing when the
 * playlist activation changes and holding none while the playlist is inactive.
 */
export class PartInstancesForActivationObserver {
	readonly #cache: ContentCache
	readonly #signal: AbortSignal
	readonly #onChanged: () => void

	#activationId: RundownPlaylistActivationId | undefined

	/** The lifetime of the subscription for the current activation */
	#subscription: AbortScope | undefined

	readonly #resubscribe: PromiseDebounce

	constructor(cache: ContentCache, signal: AbortSignal, onChanged: () => void) {
		this.#cache = cache
		this.#signal = signal
		this.#onChanged = onChanged

		this.#resubscribe = new PromiseDebounce(
			async () => {
				try {
					// End the previous subscription before discarding its documents
					this.#subscription?.abort()
					this.#subscription = undefined
					this.#cache.PartInstances.remove({})

					if (!this.#activationId) {
						this.#onChanged()
						return
					}

					const subscription = createChildAbort(this.#signal)
					this.#subscription = subscription

					await observeUIPartInstances(
						this.#activationId,
						this.#cache.PartInstances,
						subscription.signal,
						this.#onChanged
					)
				} catch (e) {
					logger.error(`Error in PartInstancesForActivationObserver: ${stringifyError(e)}`)
				}
			},
			ACTIVATION_DEBOUNCE,
			signal
		)
	}

	setActivation(activationId: RundownPlaylistActivationId | undefined): void {
		if (this.#activationId === activationId) return
		this.#activationId = activationId

		this.#resubscribe.trigger()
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
	readonly #signal: AbortSignal

	#showStyleObserver!: ReactiveObserverGroup
	#pieceInstancesObserver!: ReactiveObserverGroup

	#showStyleBaseIds: ShowStyleBaseId[] = []
	#onAirPartInstanceId: PartInstanceId | undefined

	readonly #updateShowStyleBaseIds: Debounced<[]>

	private constructor(cache: ContentCache, signal: AbortSignal) {
		this.#cache = cache
		this.#signal = signal

		this.#updateShowStyleBaseIds = createDebounce(
			() => {
				const showStyleBaseIds = _.uniq(
					this.#cache.Rundowns.findFetch({}).map((rundown) => rundown.showStyleBaseId)
				)
				if (equivalentArrays(showStyleBaseIds, this.#showStyleBaseIds)) return

				this.#showStyleBaseIds = showStyleBaseIds
				this.#showStyleObserver.restart()
			},
			FREEZE_FRAME_INPUTS_DEBOUNCE,
			signal
		)
	}

	static async create(
		rundownIds: RundownId[],
		cache: ContentCache,
		signal: AbortSignal
	): Promise<FreezeFrameInputsObserver> {
		const observer = new FreezeFrameInputsObserver(cache, signal)

		observer.#showStyleObserver = await reactiveObserverGroup(
			`playlistTimingState.showStyleBaseIds: ${rundownIds.join(', ')}`,
			signal,
			async (generationSignal) => {
				cache.ShowStyleSourceLayers.remove({})

				await ShowStyleBases.observe(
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
					{ projection: { _id: 1, sourceLayersWithOverrides: 1 }, signal: generationSignal }
				)
			}
		)

		observer.#pieceInstancesObserver = await reactiveObserverGroup(
			`playlistTimingState.onAirPieceInstances: ${rundownIds.join(', ')}`,
			signal,
			async (generationSignal) => {
				cache.PieceInstances.remove({})
				const partInstanceId = observer.#onAirPartInstanceId
				if (!partInstanceId) return

				await PieceInstances.observeChanges(
					// restarted every time that the on-air PartInstance changes
					{ partInstanceId, reset: { $ne: true } },
					cache.PieceInstances.link(),
					{ projection: freezeFramePieceInstanceFieldSpecifier, signal: generationSignal }
				)
			}
		)

		await Rundowns.observeChanges(
			{ _id: { $in: rundownIds } },
			cache.Rundowns.link(() => observer.#updateShowStyleBaseIds()),
			{ projection: rundownFieldSpecifier, signal }
		)

		return observer
	}

	/** Follow the PieceInstances of this PartInstance, or of none */
	setOnAirPartInstance(partInstanceId: PartInstanceId | undefined): void {
		if (this.#signal.aborted || this.#onAirPartInstanceId === partInstanceId) return
		this.#onAirPartInstanceId = partInstanceId
		this.#pieceInstancesObserver.restart()
	}
}
