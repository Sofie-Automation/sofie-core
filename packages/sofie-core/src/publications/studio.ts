import { z } from 'zod'
import { check, zAnyArray } from '../lib/check.js'
import { MeteorPubSub } from '@sofie-automation/meteor-lib/dist/api/pubsub'
import { getActiveRoutes, getRoutedMappings } from '@sofie-automation/meteor-lib/dist/collections/Studios'
import type { ExternalMessageQueueObj } from '@sofie-automation/corelib/dist/dataModel/ExternalMessageQueue'
import {
	type CustomPublish,
	type SetupObserversResult,
	setUpOptimizedObserverArray,
	type TriggerUpdate,
} from '../lib/customPublication/index.js'
import { literal } from '@sofie-automation/corelib/dist/lib'
import type { ReadonlyDeep } from 'type-fest'
import type { FindOptions } from '@sofie-automation/meteor-lib/dist/collections/lib'
import { applyAndValidateOverrides } from '@sofie-automation/corelib/dist/settings/objectWithOverrides'
import type { PeripheralDeviceId, StudioId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import {
	ExpectedPackages,
	ExpectedPackageWorkStatuses,
	ExternalMessageQueue,
	PackageContainerStatuses,
	PackageInfos,
	Studios,
} from '../collections/index.js'
import type { MongoQuery } from '@sofie-automation/corelib/dist/mongo'
import type { RoutedMappings } from '@sofie-automation/shared-lib/dist/core/model/Timeline'
import type { DBStudio } from '@sofie-automation/corelib/dist/dataModel/Studio'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import {
	PeripheralDevicePubSub,
	PeripheralDevicePubSubCollectionsNames,
} from '@sofie-automation/shared-lib/dist/pubsub/peripheralDevice'
import { triggerWriteAccessBecauseNoCheckNecessary } from '../security/securityVerify.js'
import { checkAccessAndGetPeripheralDevice } from '../security/check.js'
import { assertConnectionHasOneOfPermissions } from '../security/auth.js'
import { fetchStudioIds } from '../optimizations.js'
import type { PublicationRegistry } from '../publicationRegistry.js'
import { SofieError } from '@sofie-automation/corelib/dist/error'

export function registerStudioPublications(registry: PublicationRegistry): void {
	registry.publish(
		CorelibPubSub.studios,
		async (_context, studioIds: StudioId[] | null, _token: string | undefined) => {
			check(studioIds, zAnyArray.nullish())

			triggerWriteAccessBecauseNoCheckNecessary()

			// If values were provided, they must have values
			if (studioIds && studioIds.length === 0) return null

			// Add the requested filter
			const selector: MongoQuery<DBStudio> = {}
			if (studioIds) selector._id = { $in: studioIds }

			return Studios.findWithCursor(selector)
		}
	)

	registry.publish(
		CorelibPubSub.externalMessageQueue,
		async (_context, selector: MongoQuery<ExternalMessageQueueObj>, _token: string | undefined) => {
			triggerWriteAccessBecauseNoCheckNecessary()

			if (!selector) throw new SofieError(400, 'selector argument missing')
			const modifier: FindOptions<ExternalMessageQueueObj> = {
				fields: {},
			}

			return ExternalMessageQueue.findWithCursor(selector, modifier)
		}
	)

	registry.publish(
		CorelibPubSub.expectedPackages,
		async (_context, studioIds: StudioId[], _token: string | undefined) => {
			// Note: This differs from the expected packages sent to the Package Manager, instead @see PubSub.expectedPackagesForDevice
			check(studioIds, zAnyArray)

			triggerWriteAccessBecauseNoCheckNecessary()

			if (studioIds.length === 0) return null

			return ExpectedPackages.findWithCursor({
				studioId: { $in: studioIds },
			})
		}
	)
	registry.publish(
		CorelibPubSub.expectedPackageWorkStatuses,
		async (_context, studioIds: StudioId[], _token: string | undefined) => {
			check(studioIds, zAnyArray)
			triggerWriteAccessBecauseNoCheckNecessary()

			if (studioIds.length === 0) return null

			return ExpectedPackageWorkStatuses.findWithCursor({
				studioId: { $in: studioIds },
			})
		}
	)
	registry.publish(
		CorelibPubSub.packageContainerStatuses,
		async (_context, studioIds: StudioId[], _token: string | undefined) => {
			check(studioIds, zAnyArray)

			triggerWriteAccessBecauseNoCheckNecessary()

			if (studioIds.length === 0) return null

			return PackageContainerStatuses.findWithCursor({
				studioId: { $in: studioIds },
			})
		}
	)

	registry.publish(
		CorelibPubSub.packageInfos,
		async (_context, deviceId: PeripheralDeviceId, _token: string | undefined) => {
			check(deviceId, z.string())

			triggerWriteAccessBecauseNoCheckNecessary()

			return PackageInfos.findWithCursor({ deviceId })
		}
	)

	registry.customPublish(
		PeripheralDevicePubSub.mappingsForDevice,
		PeripheralDevicePubSubCollectionsNames.studioMappings,
		async (context, pub, deviceId: PeripheralDeviceId, token: string | undefined) => {
			check(deviceId, z.string())

			const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, token, context)

			const studioId = peripheralDevice.studioAndConfigId?.studioId
			if (!studioId) return

			await createObserverForMappingsPublication(pub, studioId)
		}
	)

	registry.customPublish(
		MeteorPubSub.mappingsForStudio,
		PeripheralDevicePubSubCollectionsNames.studioMappings,
		async (context, pub) => {
			assertConnectionHasOneOfPermissions(context.connection, 'testing')

			// Find the first studioId. There should only be one, but we don't know what it will be
			const studioIds = await fetchStudioIds({})
			if (studioIds.length < 1) throw new Error('No studios found')

			await createObserverForMappingsPublication(pub, studioIds[0])
		}
	)
}

interface RoutedMappingsArgs {
	readonly studioId: StudioId
}

type RoutedMappingsState = Record<string, never>

interface RoutedMappingsUpdateProps {
	invalidateStudio: boolean
}

async function setupMappingsPublicationObservers(
	args: ReadonlyDeep<RoutedMappingsArgs>,
	triggerUpdate: TriggerUpdate<RoutedMappingsUpdateProps>
): Promise<SetupObserversResult> {
	// Set up observers:
	return [
		Studios.observeChanges(
			args.studioId,
			{
				added: () => triggerUpdate({ invalidateStudio: true }),
				changed: () => triggerUpdate({ invalidateStudio: true }),
				removed: () => triggerUpdate({ invalidateStudio: true }),
			},
			{
				projection: {
					// It should be enough to watch the mappingsHash, since that should change whenever there is a
					// change to the mappings or the routes
					mappingsHash: 1,
				},
			}
		),
	]
}
async function manipulateMappingsPublicationData(
	args: RoutedMappingsArgs,
	_state: Partial<RoutedMappingsState>,
	_updateProps: Partial<RoutedMappingsUpdateProps> | undefined
): Promise<RoutedMappings[] | null> {
	// Prepare data for publication:

	// Ignore _updateProps, as we arent caching anything so we have to rerun from scratch no matter what

	const studio = await Studios.findOneAsync(args.studioId)
	if (!studio) return []

	const routes = getActiveRoutes(applyAndValidateOverrides(studio.routeSetsWithOverrides).obj)
	const rawMappings = applyAndValidateOverrides(studio.mappingsWithOverrides)
	const routedMappings = getRoutedMappings(rawMappings.obj, routes)

	return [
		literal<RoutedMappings>({
			_id: studio._id,
			mappingsHash: studio.mappingsHash,
			mappings: routedMappings,
		}),
	]
}

/** Create an observer for each publication, to simplify the stop conditions */
async function createObserverForMappingsPublication(pub: CustomPublish<RoutedMappings>, studioId: StudioId) {
	await setUpOptimizedObserverArray<
		RoutedMappings,
		RoutedMappingsArgs,
		RoutedMappingsState,
		RoutedMappingsUpdateProps
	>(
		`${PeripheralDevicePubSubCollectionsNames.studioMappings}_${studioId}`,
		{ studioId },
		setupMappingsPublicationObservers,
		manipulateMappingsPublicationData,
		pub
	)
}
