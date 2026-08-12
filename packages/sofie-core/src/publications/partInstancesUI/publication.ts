import { z } from 'zod'
import { PartInstanceId, RundownPlaylistActivationId, SegmentId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { check } from '../../lib/check'
import {
	CustomPublish,
	CustomPublishCollection,
	SetupObserversResult,
	TriggerUpdate,
	observeCustomPublication,
	setUpCollectionOptimizedObserver,
} from '../../lib/customPublication'
import type { InMemoryMongoCollection } from '@sofie-automation/corelib/dist/memoryCollection/index'
import { logger } from '../../logging'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import { CustomCollectionName } from '@sofie-automation/corelib/dist/dataModel/Collections'
import { ContentCache, PartInstanceOmitedFields, createReactiveContentCache } from './reactiveContentCache'
import type { ReadonlyDeep } from 'type-fest'
import { RundownPlaylists } from '../../collections'
import { literal } from '@sofie-automation/corelib/dist/lib'
import { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { MongoFieldSpecifierOnesStrict } from '@sofie-automation/corelib/dist/mongo'
import { RundownsObserver } from '../lib/rundownsObserver'
import { RundownContentObserver } from './rundownContentObserver'
import { DBPartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import {
	extractRanks,
	findMarkerPosition,
	modifyPartInstanceForQuickLoop,
	stringsToIndexLookup,
} from '../lib/quickLoop'
import { resolvePartForBranding } from '@sofie-automation/corelib/dist/playout/branding'
import { triggerWriteAccessBecauseNoCheckNecessary } from '../../security/securityVerify'
import type { PublicationRegistry } from '../../publicationRegistry'

interface UIPartInstancesArgs {
	readonly playlistActivationId: RundownPlaylistActivationId
}

export interface UIPartInstancesState {
	contentCache: ReadonlyDeep<ContentCache>
}

interface UIPartInstancesUpdateProps {
	newCache: ContentCache

	invalidateSegmentIds: SegmentId[]
	invalidatePartInstanceIds: PartInstanceId[]

	invalidateQuickLoop: boolean
}

type RundownPlaylistFields = '_id' | 'studioId' | 'rundownIdsInOrder'
const rundownPlaylistFieldSpecifier = literal<
	MongoFieldSpecifierOnesStrict<Pick<DBRundownPlaylist, RundownPlaylistFields>>
>({
	_id: 1,
	studioId: 1,
	rundownIdsInOrder: 1,
})

async function setupUIPartInstancesPublicationObservers(
	args: ReadonlyDeep<UIPartInstancesArgs>,
	triggerUpdate: TriggerUpdate<UIPartInstancesUpdateProps>,
	signal: AbortSignal
): Promise<SetupObserversResult> {
	const playlist = (await RundownPlaylists.findOneAsync(
		{ activationId: args.playlistActivationId },
		{
			projection: rundownPlaylistFieldSpecifier,
		}
	)) as Pick<DBRundownPlaylist, RundownPlaylistFields> | undefined
	if (!playlist) throw new Error(`RundownPlaylist with activationId="${args.playlistActivationId}" not found!`)

	await RundownsObserver.createForPlaylist(
		playlist.studioId,
		playlist._id,
		signal,
		async (rundownIds, invocationSignal) => {
			logger.silly(`Creating new RundownContentObserver`)

			const cache = createReactiveContentCache()

			// Push update
			triggerUpdate({ newCache: cache })

			await RundownContentObserver.create(
				playlist.studioId,
				args.playlistActivationId,
				rundownIds,
				cache,
				invocationSignal
			)

			cache.Segments.observeChanges(
				{
					added: (id) => triggerUpdate({ invalidateSegmentIds: [id] }),
					changed: (id) => triggerUpdate({ invalidateSegmentIds: [id] }),
					removed: (id) => triggerUpdate({ invalidateSegmentIds: [id] }),
				},
				undefined,
				{ signal: invocationSignal }
			)
			cache.PartInstances.observe(
				{
					added: (doc) => triggerUpdate({ invalidatePartInstanceIds: [doc._id] }),
					changed: (doc, oldDoc) => {
						if (doc.part._rank !== oldDoc.part._rank) {
							// with part rank change we need to invalidate the entire segment,
							// as the order may affect which unchanged parts are/aren't in quickLoop
							triggerUpdate({ invalidateSegmentIds: [doc.segmentId] })
						} else {
							triggerUpdate({ invalidatePartInstanceIds: [doc._id] })
						}
					},
					removed: (doc) => triggerUpdate({ invalidatePartInstanceIds: [doc._id] }),
				},
				undefined,
				{ signal: invocationSignal }
			)
			cache.RundownPlaylists.observeChanges(
				{
					added: () => triggerUpdate({ invalidateQuickLoop: true }),
					changed: () => triggerUpdate({ invalidateQuickLoop: true }),
					removed: () => triggerUpdate({ invalidateQuickLoop: true }),
				},
				undefined,
				{ signal: invocationSignal }
			)
			cache.StudioSettings.observeChanges(
				{
					added: () => triggerUpdate({ invalidateQuickLoop: true }),
					changed: () => triggerUpdate({ invalidateQuickLoop: true }),
					removed: () => triggerUpdate({ invalidateQuickLoop: true }),
				},
				undefined,
				{ signal: invocationSignal }
			)
		}
	)
}

export async function manipulateUIPartInstancesPublicationData(
	_args: ReadonlyDeep<UIPartInstancesArgs>,
	state: Partial<UIPartInstancesState>,
	collection: CustomPublishCollection<DBPartInstance>,
	updateProps: Partial<ReadonlyDeep<UIPartInstancesUpdateProps>> | undefined
): Promise<void> {
	// Prepare data for publication:

	if (updateProps?.newCache !== undefined) {
		state.contentCache = updateProps.newCache ?? undefined
	}

	if (!state.contentCache) {
		// Remove all the partInstances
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
			{
				segments: state.contentCache.Segments,
				partInstances: state.contentCache.PartInstances,
				parts: state.contentCache.Parts,
			},
			rundownRanks
		)
	const quickLoopEndPosition =
		playlist.quickLoop?.end &&
		findMarkerPosition(
			playlist.quickLoop.end,
			Infinity,
			{
				segments: state.contentCache.Segments,
				partInstances: state.contentCache.PartInstances,
				parts: state.contentCache.Parts,
			},
			rundownRanks
		)

	updateProps?.invalidatePartInstanceIds?.forEach((partId) => {
		collection.remove(partId) // if it still exists, it will be replaced in the next step
	})

	const invalidatedSegmentsSet = new Set(updateProps?.invalidateSegmentIds ?? [])
	const invalidatedPartInstancesSet = new Set(updateProps?.invalidatePartInstanceIds ?? [])

	for (const partInstance of state.contentCache.PartInstances.findFetch({})) {
		if (
			updateProps?.invalidateQuickLoop ||
			invalidatedSegmentsSet.has(partInstance.segmentId) ||
			invalidatedPartInstancesSet.has(partInstance._id)
		) {
			modifyPartInstanceForQuickLoop(
				partInstance,
				segmentRanks,
				rundownRanks,
				playlist,
				studioSettings.settings,
				quickLoopStartPosition,
				quickLoopEndPosition
			)

			// Flatten the Branding overrides, so that consumers see the Part as it should be displayed
			partInstance.part = resolvePartForBranding(partInstance.part, partInstance.brandingId)

			collection.replace(partInstance)
		}
	}
}

export type UIPartInstance = Omit<DBPartInstance, PartInstanceOmitedFields>

/**
 * Subscribe the given receiver to the UI PartInstances of a playlist activation.
 *
 * Shared by the DDP publication and by in-process consumers (via `observeCustomPublication`), so
 * that both join the same optimized observer and see identical documents.
 */
async function subscribeToUIPartInstances(
	playlistActivationId: RundownPlaylistActivationId,
	receiver: CustomPublish<UIPartInstance>
): Promise<void> {
	await setUpCollectionOptimizedObserver<
		UIPartInstance,
		UIPartInstancesArgs,
		UIPartInstancesState,
		UIPartInstancesUpdateProps
	>(
		`pub_${CorelibPubSub.uiPartInstances}_${playlistActivationId}`,
		{ playlistActivationId },
		setupUIPartInstancesPublicationObservers,
		manipulateUIPartInstancesPublicationData,
		receiver
	)
}

/**
 * Observe the UI PartInstances of a playlist activation in-process, maintaining them in the given
 * collection for the lifetime of `signal`.
 *
 * These are the PartInstances as the UI sees them, which is not the same as the PartInstances
 * collection: a QuickLoop with forced auto-next rewrites expectedDuration and can mark Parts
 * invalid. Note that this is keyed on the activation, so there are none when a playlist is not
 * active - which is also what the UI sees.
 */
export async function observeUIPartInstances(
	playlistActivationId: RundownPlaylistActivationId,
	collection: InMemoryMongoCollection<UIPartInstance>,
	signal: AbortSignal,
	onChanged?: () => void
): Promise<void> {
	await observeCustomPublication(
		collection,
		async (receiver) => subscribeToUIPartInstances(playlistActivationId, receiver),
		signal,
		onChanged
	)
}

export function registerPartInstancesUIPublications(registry: PublicationRegistry): void {
	registry.customPublish(
		CorelibPubSub.uiPartInstances,
		CustomCollectionName.UIPartInstances,
		async (_context, pub, playlistActivationId: RundownPlaylistActivationId | null) => {
			check(playlistActivationId, z.string().nullish())

			triggerWriteAccessBecauseNoCheckNecessary()

			if (!playlistActivationId) {
				logger.info(`Pub.${CorelibPubSub.uiPartInstances}: Not playlistActivationId`)
				return
			}

			await subscribeToUIPartInstances(playlistActivationId, pub)
		}
	)
}
