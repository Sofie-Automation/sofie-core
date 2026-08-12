import { z } from 'zod'
import { PackageInfo } from '@sofie-automation/blueprints-integration'
import {
	BucketAdLibActionId,
	BucketAdLibId,
	BucketId,
	ExpectedPackageId,
	PackageContainerPackageId,
	ShowStyleBaseId,
	StudioId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import { MongoFieldSpecifierOnesStrict } from '@sofie-automation/corelib/dist/mongo'
import type { ReadonlyDeep } from 'type-fest'
import { CustomCollectionName, MeteorPubSub } from '@sofie-automation/meteor-lib/dist/api/pubsub'
import { UIBucketContentStatus } from '@sofie-automation/meteor-lib/dist/api/rundownNotifications'
import { Buckets, MediaObjects, PackageContainerPackageStatuses, PackageInfos, Studios } from '../../../collections'
import { literal } from '@sofie-automation/corelib/dist/lib'
import {
	CustomPublishCollection,
	setUpCollectionOptimizedObserver,
	TriggerUpdate,
	SetupObserversResult,
} from '../../../lib/customPublication'
import type { PublicationRegistry } from '../../../publicationRegistry'
import { BucketContentCache, createReactiveContentCache } from './bucketContentCache'
import { Bucket } from '@sofie-automation/corelib/dist/dataModel/Bucket'
import {
	addItemsWithDependenciesChangesToChangedSet,
	fetchStudio,
	IContentStatusesUpdatePropsBase,
	mediaObjectFieldSpecifier,
	packageContainerPackageStatusesFieldSpecifier,
	packageInfoFieldSpecifier,
	PieceDependencies,
	studioFieldSpecifier,
} from '../common'
import { BucketContentObserver } from './bucketContentObserver'
import { regenerateForBucketActionIds, regenerateForBucketAdLibIds } from './regenerateForItem'
import { PieceContentStatusStudio } from '../checkPieceContentStatus'
import { check } from '../../../lib/check'
import { triggerWriteAccessBecauseNoCheckNecessary } from '../../../security/securityVerify'
import { PieceContentStatusMessageFactory } from '../messageFactory'

interface UIBucketContentStatusesArgs {
	readonly studioId: StudioId
	readonly bucketId: BucketId
}

interface UIBucketContentStatusesState {
	contentCache: ReadonlyDeep<BucketContentCache>

	studio: PieceContentStatusStudio

	showStyleMessageFactories: Map<ShowStyleBaseId, PieceContentStatusMessageFactory>

	adlibDependencies: Map<BucketAdLibId, PieceDependencies>
	actionDependencies: Map<BucketAdLibActionId, PieceDependencies>
}

interface UIBucketContentStatusesUpdateProps extends IContentStatusesUpdatePropsBase {
	newCache: BucketContentCache

	invalidateBucketAdlibIds: BucketAdLibId[]
	invalidateBucketActionIds: BucketAdLibActionId[]
}

type BucketFields = '_id' | 'studioId'
const bucketFieldSpecifier = literal<MongoFieldSpecifierOnesStrict<Pick<Bucket, BucketFields>>>({
	_id: 1,
	studioId: 1,
})

async function setupUIBucketContentStatusesPublicationObservers(
	args: ReadonlyDeep<UIBucketContentStatusesArgs>,
	triggerUpdate: TriggerUpdate<UIBucketContentStatusesUpdateProps>,
	signal: AbortSignal
): Promise<SetupObserversResult> {
	const trackMediaObjectChange = (mediaId: string): Partial<UIBucketContentStatusesUpdateProps> => ({
		invalidateMediaObjectMediaId: [mediaId],
	})
	const trackPackageInfoChange = (id: ExpectedPackageId): Partial<UIBucketContentStatusesUpdateProps> => ({
		invalidateExpectedPackageId: [id],
	})
	const trackPackageContainerPackageStatusChange = (
		id: PackageContainerPackageId
	): Partial<UIBucketContentStatusesUpdateProps> => ({
		invalidatePackageContainerPackageStatusesId: [id],
	})

	const trackAdlibChange = (id: BucketAdLibId): Partial<UIBucketContentStatusesUpdateProps> => ({
		invalidateBucketAdlibIds: [id],
	})
	const trackActionChange = (id: BucketAdLibActionId): Partial<UIBucketContentStatusesUpdateProps> => ({
		invalidateBucketActionIds: [id],
	})

	// Future: we should watch to make sure the studioId of the bucket doesnt change
	const bucket = (await Buckets.findOneAsync(args.bucketId, {
		projection: bucketFieldSpecifier,
	})) as Pick<Bucket, BucketFields> | undefined
	if (!bucket || bucket.studioId !== args.studioId) throw new Error(`Bucket "${args.bucketId}" not found!`)

	const contentCache = createReactiveContentCache()
	triggerUpdate({ newCache: contentCache })

	// Set up observers:
	contentCache.BucketAdLibs.observeChanges(
		{
			added: (id) => triggerUpdate(trackAdlibChange(id)),
			changed: (id) => triggerUpdate(trackAdlibChange(id)),
			removed: (id) => triggerUpdate(trackAdlibChange(id)),
		},
		undefined,
		{ signal }
	)
	contentCache.BucketAdLibActions.observeChanges(
		{
			added: (id) => triggerUpdate(trackActionChange(id)),
			changed: (id) => triggerUpdate(trackActionChange(id)),
			removed: (id) => triggerUpdate(trackActionChange(id)),
		},
		undefined,
		{ signal }
	)
	contentCache.Blueprints.observeChanges(
		{
			added: () => triggerUpdate({ invalidateAll: true }),
			changed: () => triggerUpdate({ invalidateAll: true }),
			removed: () => triggerUpdate({ invalidateAll: true }),
		},
		undefined,
		{ signal }
	)
	contentCache.ShowStyleSourceLayers.observeChanges(
		{
			added: () => triggerUpdate({ invalidateAll: true }),
			changed: () => triggerUpdate({ invalidateAll: true }),
			removed: () => triggerUpdate({ invalidateAll: true }),
		},
		undefined,
		{ signal }
	)

	await Promise.all([
		BucketContentObserver.create(args.bucketId, contentCache, signal),

		Studios.observeChanges(
			{ _id: bucket.studioId },
			{
				added: (id) => triggerUpdate({ invalidateStudio: id }),
				changed: (id) => triggerUpdate({ invalidateStudio: id }),
				removed: (id) => triggerUpdate({ invalidateStudio: id }),
			},
			{ projection: studioFieldSpecifier, signal }
		),

		// Watch for affecting objects
		MediaObjects.observe(
			{ studioId: bucket.studioId },
			{
				added: (obj) => triggerUpdate(trackMediaObjectChange(obj.mediaId)),
				changed: (obj) => triggerUpdate(trackMediaObjectChange(obj.mediaId)),
				removed: (obj) => triggerUpdate(trackMediaObjectChange(obj.mediaId)),
			},
			{ projection: mediaObjectFieldSpecifier, signal }
		),
		PackageInfos.observe(
			{
				studioId: bucket.studioId,
				type: {
					$in: [PackageInfo.Type.SCAN, PackageInfo.Type.DEEPSCAN],
				},
			},
			{
				added: (obj) => triggerUpdate(trackPackageInfoChange(obj.packageId)),
				changed: (obj) => triggerUpdate(trackPackageInfoChange(obj.packageId)),
				removed: (obj) => triggerUpdate(trackPackageInfoChange(obj.packageId)),
			},
			{ projection: packageInfoFieldSpecifier, signal }
		),
		PackageContainerPackageStatuses.observeChanges(
			{ studioId: bucket.studioId },
			{
				added: (id) => triggerUpdate(trackPackageContainerPackageStatusChange(id)),
				changed: (id) => triggerUpdate(trackPackageContainerPackageStatusChange(id)),
				removed: (id) => triggerUpdate(trackPackageContainerPackageStatusChange(id)),
			},
			{ projection: packageContainerPackageStatusesFieldSpecifier, signal }
		),
	])
}

async function manipulateUIBucketContentStatusesPublicationData(
	_args: UIBucketContentStatusesArgs,
	state: Partial<UIBucketContentStatusesState>,
	collection: CustomPublishCollection<UIBucketContentStatus>,
	updateProps: Partial<ReadonlyDeep<UIBucketContentStatusesUpdateProps>> | undefined
): Promise<void> {
	// Prepare data for publication:

	// Ensure the cached studio/showstyle id are updated
	const invalidateAllItems =
		!updateProps || updateProps.newCache || updateProps.invalidateStudio || updateProps.invalidateAll

	if (invalidateAllItems) {
		// Everything is invalid, reset everything
		delete state.adlibDependencies
		delete state.actionDependencies
		collection.remove(null)
	}

	if (updateProps?.invalidateStudio) {
		state.studio = await fetchStudio(updateProps.invalidateStudio)
	}

	if (updateProps?.newCache !== undefined) {
		state.contentCache = updateProps.newCache
	}

	// If there is no studio, then none of the objects should have been found, so delete anything that is known
	if (!state.studio || !state.contentCache) {
		delete state.adlibDependencies
		delete state.actionDependencies

		// None are valid anymore
		collection.remove(null)

		return
	}

	let regenerateActionIds: Set<BucketAdLibActionId>
	let regenerateAdlibIds: Set<BucketAdLibId>
	if (
		!state.adlibDependencies ||
		!state.actionDependencies ||
		!state.showStyleMessageFactories ||
		invalidateAllItems
	) {
		state.adlibDependencies = new Map()
		state.actionDependencies = new Map()
		state.showStyleMessageFactories = new Map()

		// force every piece to be regenerated
		collection.remove(null)
		regenerateAdlibIds = new Set(state.contentCache.BucketAdLibs.findFetch({}).map((p) => p._id))
		regenerateActionIds = new Set(state.contentCache.BucketAdLibActions.findFetch({}).map((p) => p._id))

		// prepare the message factories
		for (const showStyle of state.contentCache.ShowStyleSourceLayers.findFetch({})) {
			const blueprint = state.contentCache.Blueprints.findOne(showStyle.blueprintId)
			state.showStyleMessageFactories.set(showStyle._id, new PieceContentStatusMessageFactory(blueprint))
		}
	} else {
		regenerateAdlibIds = new Set(updateProps.invalidateBucketAdlibIds)
		regenerateActionIds = new Set(updateProps.invalidateBucketActionIds)

		// Look for which docs should be updated based on the media objects/packages
		addItemsWithDependenciesChangesToChangedSet<BucketAdLibId>(
			updateProps,
			regenerateAdlibIds,
			state.adlibDependencies
		)
		addItemsWithDependenciesChangesToChangedSet<BucketAdLibActionId>(
			updateProps,
			regenerateActionIds,
			state.actionDependencies
		)
	}

	await regenerateForBucketAdLibIds(
		state.contentCache,
		state.studio,
		state.adlibDependencies,
		state.showStyleMessageFactories,
		collection,
		regenerateAdlibIds
	)
	await regenerateForBucketActionIds(
		state.contentCache,
		state.studio,
		state.actionDependencies,
		state.showStyleMessageFactories,
		collection,
		regenerateActionIds
	)
}

export function registerBucketContentStatusUIPublications(registry: PublicationRegistry): void {
	registry.customPublish(
		MeteorPubSub.uiBucketContentStatuses,
		CustomCollectionName.UIBucketContentStatuses,
		async (_context, pub, studioId: StudioId, bucketId: BucketId) => {
			check(studioId, z.string())
			check(bucketId, z.string())

			triggerWriteAccessBecauseNoCheckNecessary()

			await setUpCollectionOptimizedObserver<
				UIBucketContentStatus,
				UIBucketContentStatusesArgs,
				UIBucketContentStatusesState,
				UIBucketContentStatusesUpdateProps
			>(
				`pub_${MeteorPubSub.uiBucketContentStatuses}_${studioId}_${bucketId}`,
				{ studioId, bucketId },
				setupUIBucketContentStatusesPublicationObservers,
				manipulateUIBucketContentStatusesPublicationData,
				pub,
				100
			)
		}
	)
}
