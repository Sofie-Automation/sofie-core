import { resolvePieceForBranding } from '@sofie-automation/corelib/dist/playout/branding'
import { type BrandingState, updateProjectedBrandingId } from '../lib/branding.js'
import { z } from 'zod'
import type { PieceId, PartId, RundownId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { check, zAnyArray } from '../../lib/check.js'
import {
	type CustomPublishCollection,
	type SetupObserversResult,
	type TriggerUpdate,
	setUpCollectionOptimizedObserver,
	type CustomPublish,
} from '../../lib/customPublication/index.js'
import { normaliseIds } from '../lib/lib.js'
import { logger } from '../../logging.js'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import { CustomCollectionName } from '@sofie-automation/corelib/dist/dataModel/Collections'
import { type ContentCache, type AdLibPieceOmitedFields, createReactiveContentCache } from './reactiveContentCache.js'
import type { ReadonlyDeep } from 'type-fest'
import type { AdLibPiece } from '@sofie-automation/corelib/dist/dataModel/AdLibPiece'
import { RundownContentObserver, type UIAdLibPiecesArgs } from './rundownContentObserver.js'
import { triggerWriteAccessBecauseNoCheckNecessary } from '../../security/securityVerify.js'
import type { PublicationRegistry } from '../../publicationRegistry.js'

export interface UIAdLibPiecesState extends BrandingState {
	contentCache: ReadonlyDeep<ContentCache>
}

interface UIAdLibPiecesUpdateProps {
	newCache: ContentCache

	/** The Branding may have changed, so it must be resolved again to check */
	invalidateBranding: boolean

	invalidateAdLibPieceIds: PieceId[]
}

async function setupUIAdLibPiecesPublicationObservers(
	args: ReadonlyDeep<UIAdLibPiecesArgs>,
	triggerUpdate: TriggerUpdate<UIAdLibPiecesUpdateProps>
): Promise<SetupObserversResult> {
	logger.silly(`Creating new RundownContentObserver`)

	const cache = createReactiveContentCache()

	// Push update
	triggerUpdate({ newCache: cache })

	const contentObserver = await RundownContentObserver.create(args, cache)

	// Note: this is attached after the content observer has been populated, so it will be told about
	// every document already in the cache
	const innerQueries = [
		// Any change to these means the Branding may have changed
		cache.RundownPlaylists.observeChanges({
			added: () => triggerUpdate({ invalidateBranding: true }),
			changed: () => triggerUpdate({ invalidateBranding: true }),
			removed: () => triggerUpdate({ invalidateBranding: true }),
		}),
		cache.PartInstances.observeChanges({
			added: () => triggerUpdate({ invalidateBranding: true }),
			changed: () => triggerUpdate({ invalidateBranding: true }),
			removed: () => triggerUpdate({ invalidateBranding: true }),
		}),
		cache.AdLibPieces.observeChanges({
			added: (id) => triggerUpdate({ invalidateAdLibPieceIds: [id] }),
			changed: (id) => triggerUpdate({ invalidateAdLibPieceIds: [id] }),
			removed: (id) => triggerUpdate({ invalidateAdLibPieceIds: [id] }),
		}),
	]

	// Set up observers:
	return [
		{
			stop: () => {
				contentObserver.dispose()

				for (const query of innerQueries) {
					query.stop()
				}
			},
		},
	]
}

export async function manipulateUIAdLibPiecesPublicationData(
	_args: ReadonlyDeep<UIAdLibPiecesArgs>,
	state: Partial<UIAdLibPiecesState>,
	collection: CustomPublishCollection<Omit<AdLibPiece, AdLibPieceOmitedFields>>,
	updateProps: Partial<ReadonlyDeep<UIAdLibPiecesUpdateProps>> | undefined
): Promise<void> {
	// Prepare data for publication:

	if (updateProps?.newCache !== undefined) {
		state.contentCache = updateProps.newCache ?? undefined
	}

	if (!state.contentCache) {
		// Remove all the adLibPieces
		collection.remove(null)

		return
	}

	updateProps?.invalidateAdLibPieceIds?.forEach((adLibPieceId) => {
		collection.remove(adLibPieceId) // if it still exists, it will be replaced in the next step
	})

	const invalidatedAdLibPiecesSet = new Set(updateProps?.invalidateAdLibPieceIds ?? [])

	const { brandingId, brandingChanged } = updateProjectedBrandingId(state, state.contentCache)

	for (const adLibPiece of state.contentCache.AdLibPieces.findFetch({})) {
		if (!brandingChanged && !invalidatedAdLibPiecesSet.has(adLibPiece._id)) continue

		// Flatten the Branding overrides, so that consumers see the document as it should be displayed
		const resolved = resolvePieceForBranding(adLibPiece, brandingId)
		if (!resolved) {
			// Not used with this Branding
			collection.remove(adLibPiece._id)
			continue
		}

		collection.replace(resolved)
	}
}

async function setUpUIAdLibPiecesObserver(
	args: UIAdLibPiecesArgs,
	pub: CustomPublish<Omit<AdLibPiece, AdLibPieceOmitedFields>>
): Promise<void> {
	await setUpCollectionOptimizedObserver<
		Omit<AdLibPiece, AdLibPieceOmitedFields>,
		UIAdLibPiecesArgs,
		UIAdLibPiecesState,
		UIAdLibPiecesUpdateProps
	>(
		`pub_${CustomCollectionName.UIAdLibPieces}_${JSON.stringify(args)}`,
		args,
		setupUIAdLibPiecesPublicationObservers,
		manipulateUIAdLibPiecesPublicationData,
		pub
	)
}

export function registerAdLibPiecesUIPublications(registry: PublicationRegistry): void {
	registry.customPublish(
		CorelibPubSub.uiAdLibPieces,
		CustomCollectionName.UIAdLibPieces,
		async (_context, pub, rundownIds: RundownId[]) => {
			check(rundownIds, zAnyArray)

			triggerWriteAccessBecauseNoCheckNecessary()

			if (rundownIds.length === 0) {
				// Nothing can match, so publish an empty (but ready) collection
				pub.init([])
				return
			}

			await setUpUIAdLibPiecesObserver(
				{
					type: 'inRundowns',
					// Note: the id array is deduped and sorted, so that subscriptions which differ only in the
					// ordering of their arguments are able to share an optimized observer
					rundownIds: normaliseIds(rundownIds),
				},
				pub
			)
		}
	)

	registry.customPublish(
		CorelibPubSub.uiAdLibPiecesForPart,
		CustomCollectionName.UIAdLibPieces,
		async (_context, pub, partId: PartId, sourceLayerIds: string[]) => {
			check(partId, z.string())
			check(sourceLayerIds, zAnyArray)

			triggerWriteAccessBecauseNoCheckNecessary()

			if (sourceLayerIds.length === 0) {
				// Nothing can match, so publish an empty (but ready) collection
				pub.init([])
				return
			}

			await setUpUIAdLibPiecesObserver(
				{
					type: 'forPart',
					partId,
					sourceLayerIds: normaliseIds(sourceLayerIds),
				},
				pub
			)
		}
	)
}
