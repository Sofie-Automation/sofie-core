import { resolvePartForBranding } from '@sofie-automation/corelib/dist/playout/branding'
import { type BrandingState, updateProjectedBrandingId } from '../lib/branding.js'
import { z } from 'zod'
import type { PartId, RundownPlaylistId, SegmentId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { check } from '../../lib/check.js'
import {
	type CustomPublish,
	type CustomPublishCollection,
	type SetupObserversResult,
	type TriggerUpdate,
	observeCustomPublication,
	setUpCollectionOptimizedObserver,
} from '../../lib/customPublication/index.js'
import type { InMemoryMongoCollection } from '@sofie-automation/corelib/dist/memoryCollection/index'
import type { LiveQueryHandleSync } from '../../lib/lib.js'
import { logger } from '../../logging.js'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import { CustomCollectionName } from '@sofie-automation/corelib/dist/dataModel/Collections'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import { type ContentCache, type PartOmitedFields, createReactiveContentCache } from './reactiveContentCache.js'
import type { ReadonlyDeep } from 'type-fest'
import { RundownPlaylists } from '../../collections/index.js'
import { literal } from '@sofie-automation/corelib/dist/lib'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import type { MongoFieldSpecifierOnesStrict } from '@sofie-automation/corelib/dist/mongo'
import { RundownsObserver } from '../lib/rundownsObserver.js'
import { RundownContentObserver } from './rundownContentObserver.js'
import { extractRanks, findMarkerPosition, modifyPartForQuickLoop, stringsToIndexLookup } from '../lib/quickLoop.js'
import { triggerWriteAccessBecauseNoCheckNecessary } from '../../security/securityVerify.js'
import type { PublicationRegistry } from '../../publicationRegistry.js'

interface UIPartsArgs {
	readonly playlistId: RundownPlaylistId
}

export interface UIPartsState extends BrandingState {
	contentCache: ReadonlyDeep<ContentCache>
}

interface UIPartsUpdateProps {
	newCache: ContentCache

	invalidateSegmentIds: SegmentId[]
	invalidatePartIds: PartId[]

	invalidateQuickLoop: boolean
	/** The Branding may have changed, so it must be resolved again to check */
	invalidateBranding: boolean
}

type RundownPlaylistFields = '_id' | 'studioId' | 'rundownIdsInOrder'
const rundownPlaylistFieldSpecifier = literal<
	MongoFieldSpecifierOnesStrict<Pick<DBRundownPlaylist, RundownPlaylistFields>>
>({
	_id: 1,
	studioId: 1,
	rundownIdsInOrder: 1,
})

async function setupUIPartsPublicationObservers(
	args: ReadonlyDeep<UIPartsArgs>,
	triggerUpdate: TriggerUpdate<UIPartsUpdateProps>
): Promise<SetupObserversResult> {
	const playlist = (await RundownPlaylists.findOneAsync(args.playlistId, {
		projection: rundownPlaylistFieldSpecifier,
	})) as Pick<DBRundownPlaylist, RundownPlaylistFields> | undefined
	if (!playlist) throw new Error(`RundownPlaylist "${args.playlistId}" not found!`)

	const rundownsObserver = await RundownsObserver.createForPlaylist(
		playlist.studioId,
		playlist._id,
		async (rundownIds) => {
			logger.silly(`Creating new RundownContentObserver`)

			const cache = createReactiveContentCache()

			// Push update
			triggerUpdate({ newCache: cache })

			const obs1 = await RundownContentObserver.create(playlist.studioId, playlist._id, rundownIds, cache)

			const innerQueries = [
				cache.Segments.observeChanges({
					added: (id) => triggerUpdate({ invalidateSegmentIds: [id] }),
					changed: (id) => triggerUpdate({ invalidateSegmentIds: [id] }),
					removed: (id) => triggerUpdate({ invalidateSegmentIds: [id] }),
				}),
				cache.Parts.observe({
					added: (doc) => triggerUpdate({ invalidatePartIds: [doc._id] }),
					changed: (doc, oldDoc) => {
						if (doc._rank !== oldDoc._rank) {
							// with part rank change we need to invalidate the entire segment,
							// as the order may affect which unchanged parts are/aren't in quickLoop
							triggerUpdate({ invalidateSegmentIds: [doc.segmentId] })
						} else {
							triggerUpdate({ invalidatePartIds: [doc._id] })
						}
					},
					removed: (doc) => triggerUpdate({ invalidatePartIds: [doc._id] }),
				}),
				cache.RundownPlaylists.observeChanges({
					added: () => triggerUpdate({ invalidateQuickLoop: true, invalidateBranding: true }),
					changed: (_id, fields) => {
						// Most changes are to the selected PartInstances, which only affect the Branding
						// Note: this must not set invalidateQuickLoop to false, as that would replace a pending true
						triggerUpdate({
							...('quickLoop' in fields || 'rundownIdsInOrder' in fields
								? { invalidateQuickLoop: true }
								: {}),
							invalidateBranding: true,
						})
					},
					removed: () => triggerUpdate({ invalidateQuickLoop: true, invalidateBranding: true }),
				}),
				cache.PartInstances.observeChanges({
					added: () => triggerUpdate({ invalidateBranding: true }),
					changed: () => triggerUpdate({ invalidateBranding: true }),
					removed: () => triggerUpdate({ invalidateBranding: true }),
				}),
				cache.StudioSettings.observeChanges({
					added: () => triggerUpdate({ invalidateQuickLoop: true }),
					changed: () => triggerUpdate({ invalidateQuickLoop: true }),
					removed: () => triggerUpdate({ invalidateQuickLoop: true }),
				}),
			]

			return () => {
				obs1.dispose()

				for (const query of innerQueries) {
					query.stop()
				}
			}
		}
	)

	// Set up observers:
	return [rundownsObserver]
}

export async function manipulateUIPartsPublicationData(
	_args: UIPartsArgs,
	state: Partial<UIPartsState>,
	collection: CustomPublishCollection<DBPart>,
	updateProps: Partial<ReadonlyDeep<UIPartsUpdateProps>> | undefined
): Promise<void> {
	// Prepare data for publication:

	if (updateProps?.newCache !== undefined) {
		state.contentCache = updateProps.newCache ?? undefined
	}

	if (!state.contentCache) {
		// Remove all the parts
		collection.remove(null)

		return
	}

	const playlist = state.contentCache.RundownPlaylists.findOne({})
	if (!playlist) return

	const studioSettings = state.contentCache.StudioSettings.findOne({})
	if (!studioSettings) return

	const rundownRanks = stringsToIndexLookup(playlist.rundownIdsInOrder as unknown as string[])
	const segmentRanks = extractRanks(state.contentCache.Segments.findFetch({}))

	const quickLoopStartPosition =
		playlist.quickLoop?.start &&
		findMarkerPosition(
			playlist.quickLoop.start,
			-Infinity,
			{ segments: state.contentCache.Segments, parts: state.contentCache.Parts },
			rundownRanks
		)
	const quickLoopEndPosition =
		playlist.quickLoop?.end &&
		findMarkerPosition(
			playlist.quickLoop.end,
			Infinity,
			{ segments: state.contentCache.Segments, parts: state.contentCache.Parts },
			rundownRanks
		)

	updateProps?.invalidatePartIds?.forEach((partId) => {
		collection.remove(partId) // if it still exists, it will be replaced in the next step
	})

	const invalidatedSegmentsSet = new Set(updateProps?.invalidateSegmentIds ?? [])
	const invalidatedPartsSet = new Set(updateProps?.invalidatePartIds ?? [])

	const { brandingId, brandingChanged } = updateProjectedBrandingId(state, state.contentCache)

	for (const part of state.contentCache.Parts.findFetch({})) {
		if (
			updateProps?.invalidateQuickLoop ||
			brandingChanged ||
			invalidatedSegmentsSet.has(part.segmentId) ||
			invalidatedPartsSet.has(part._id)
		) {
			modifyPartForQuickLoop(
				part,
				segmentRanks,
				rundownRanks,
				playlist,
				studioSettings.settings,
				quickLoopStartPosition,
				quickLoopEndPosition
			)

			// Flatten the Branding overrides, so that consumers see the Part as it should be displayed
			collection.replace(resolvePartForBranding(part, brandingId))
		}
	}
}

export type UIPart = Omit<DBPart, PartOmitedFields>

/**
 * Subscribe the given receiver to the UI Parts of a playlist.
 *
 * Shared by the DDP publication and by in-process consumers (via `observeCustomPublication`), so
 * that both join the same optimized observer and see identical documents.
 */
async function subscribeToUIParts(playlistId: RundownPlaylistId, receiver: CustomPublish<UIPart>): Promise<void> {
	await setUpCollectionOptimizedObserver<UIPart, UIPartsArgs, UIPartsState, UIPartsUpdateProps>(
		`pub_${CorelibPubSub.uiParts}_${playlistId}`,
		{ playlistId },
		setupUIPartsPublicationObservers,
		manipulateUIPartsPublicationData,
		receiver
	)
}

/**
 * Observe the UI Parts of a playlist in-process, maintaining them in the given collection.
 *
 * These are the Parts as the UI sees them, which is not the same as the Parts collection: a
 * QuickLoop with forced auto-next rewrites expectedDuration and can mark Parts invalid.
 */
export async function observeUIParts(
	playlistId: RundownPlaylistId,
	collection: InMemoryMongoCollection<UIPart>,
	onChanged?: () => void
): Promise<LiveQueryHandleSync> {
	return observeCustomPublication(collection, async (receiver) => subscribeToUIParts(playlistId, receiver), onChanged)
}

export function registerPartsUIPublications(registry: PublicationRegistry): void {
	registry.customPublish(
		CorelibPubSub.uiParts,
		CustomCollectionName.UIParts,
		async (_context, pub, playlistId: RundownPlaylistId | null) => {
			check(playlistId, z.string().nullish())

			triggerWriteAccessBecauseNoCheckNecessary()

			if (!playlistId) {
				logger.warn(`Pub.uiParts: Not allowed: "${playlistId}"`)
				return
			}

			await subscribeToUIParts(playlistId, pub)
		}
	)
}
