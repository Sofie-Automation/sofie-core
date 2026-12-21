import { resolveAdLibActionForBranding } from '@sofie-automation/corelib/dist/playout/branding'
import { type BrandingState, updateProjectedBrandingId } from '../lib/branding.js'
import type { RundownBaselineAdLibActionId, RundownId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { check, zAnyArray } from '../../lib/check.js'
import {
	type CustomPublishCollection,
	type SetupObserversResult,
	type TriggerUpdate,
	setUpCollectionOptimizedObserver,
} from '../../lib/customPublication/index.js'
import { normaliseIds } from '../lib/lib.js'
import { logger } from '../../logging.js'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import { CustomCollectionName } from '@sofie-automation/corelib/dist/dataModel/Collections'
import {
	type ContentCache,
	type RundownBaselineAdLibActionOmitedFields,
	createReactiveContentCache,
} from './reactiveContentCache.js'
import type { ReadonlyDeep } from 'type-fest'
import type { RundownBaselineAdLibAction } from '@sofie-automation/corelib/dist/dataModel/RundownBaselineAdLibAction'
import { RundownContentObserver, type UIRundownBaselineAdLibActionsArgs } from './rundownContentObserver.js'
import { triggerWriteAccessBecauseNoCheckNecessary } from '../../security/securityVerify.js'
import type { PublicationRegistry } from '../../publicationRegistry.js'

type PublicationDoc = Omit<RundownBaselineAdLibAction, RundownBaselineAdLibActionOmitedFields>

export interface UIRundownBaselineAdLibActionsState extends BrandingState {
	contentCache: ReadonlyDeep<ContentCache>
}

interface UIRundownBaselineAdLibActionsUpdateProps {
	newCache: ContentCache

	/** The Branding may have changed, so it must be resolved again to check */
	invalidateBranding: boolean

	invalidateAdLibActionIds: RundownBaselineAdLibActionId[]
}

async function setupUIRundownBaselineAdLibActionsPublicationObservers(
	args: ReadonlyDeep<UIRundownBaselineAdLibActionsArgs>,
	triggerUpdate: TriggerUpdate<UIRundownBaselineAdLibActionsUpdateProps>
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
		cache.RundownBaselineAdLibActions.observeChanges({
			added: (id) => triggerUpdate({ invalidateAdLibActionIds: [id] }),
			changed: (id) => triggerUpdate({ invalidateAdLibActionIds: [id] }),
			removed: (id) => triggerUpdate({ invalidateAdLibActionIds: [id] }),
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

export async function manipulateUIRundownBaselineAdLibActionsPublicationData(
	_args: ReadonlyDeep<UIRundownBaselineAdLibActionsArgs>,
	state: Partial<UIRundownBaselineAdLibActionsState>,
	collection: CustomPublishCollection<PublicationDoc>,
	updateProps: Partial<ReadonlyDeep<UIRundownBaselineAdLibActionsUpdateProps>> | undefined
): Promise<void> {
	// Prepare data for publication:

	if (updateProps?.newCache !== undefined) {
		state.contentCache = updateProps.newCache ?? undefined
	}

	if (!state.contentCache) {
		// Remove all the adLibActions
		collection.remove(null)

		return
	}

	updateProps?.invalidateAdLibActionIds?.forEach((adLibActionId) => {
		collection.remove(adLibActionId) // if it still exists, it will be replaced in the next step
	})

	const invalidatedAdLibActionsSet = new Set(updateProps?.invalidateAdLibActionIds ?? [])

	const { brandingId, brandingChanged } = updateProjectedBrandingId(state, state.contentCache)

	for (const adLibAction of state.contentCache.RundownBaselineAdLibActions.findFetch({})) {
		if (!brandingChanged && !invalidatedAdLibActionsSet.has(adLibAction._id)) continue

		// Flatten the Branding overrides, so that consumers see the document as it should be displayed
		const resolved = resolveAdLibActionForBranding(adLibAction, brandingId)
		if (!resolved) {
			// Not used with this Branding
			collection.remove(adLibAction._id)
			continue
		}

		collection.replace(resolved)
	}
}

export function registerRundownBaselineAdLibActionsUIPublications(registry: PublicationRegistry): void {
	registry.customPublish(
		CorelibPubSub.uiRundownBaselineAdLibActions,
		CustomCollectionName.UIRundownBaselineAdLibActions,
		async (_context, pub, rundownIds: RundownId[]) => {
			check(rundownIds, zAnyArray)

			triggerWriteAccessBecauseNoCheckNecessary()

			if (rundownIds.length === 0) {
				// Nothing can match, so publish an empty (but ready) collection
				pub.init([])
				return
			}

			const args: UIRundownBaselineAdLibActionsArgs = {
				// Note: the id array is deduped and sorted, so that subscriptions which differ only in the
				// ordering of their arguments are able to share an optimized observer
				rundownIds: normaliseIds(rundownIds),
			}

			await setUpCollectionOptimizedObserver<
				PublicationDoc,
				UIRundownBaselineAdLibActionsArgs,
				UIRundownBaselineAdLibActionsState,
				UIRundownBaselineAdLibActionsUpdateProps
			>(
				`pub_${CustomCollectionName.UIRundownBaselineAdLibActions}_${JSON.stringify(args)}`,
				args,
				setupUIRundownBaselineAdLibActionsPublicationObservers,
				manipulateUIRundownBaselineAdLibActionsPublicationData,
				pub
			)
		}
	)
}
