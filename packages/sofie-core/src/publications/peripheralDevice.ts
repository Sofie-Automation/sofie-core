import { check, zAnyArray } from '../lib/check.js'
import type { PeripheralDevice } from '@sofie-automation/corelib/dist/dataModel/PeripheralDevice'
import type { MongoFieldSpecifierZeroes, MongoQuery } from '@sofie-automation/corelib/dist/mongo'
import type { PeripheralDeviceId, StudioId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { PeripheralDeviceCommands, PeripheralDevices } from '../collections/index.js'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import { PeripheralDevicePubSub } from '@sofie-automation/shared-lib/dist/pubsub/peripheralDevice'
import { clone } from '@sofie-automation/corelib/dist/lib'
import { triggerWriteAccessBecauseNoCheckNecessary } from '../security/securityVerify.js'
import { checkAccessAndGetPeripheralDevice } from '../security/check.js'
import type { PublicationRegistry } from '../publicationRegistry.js'

/*
 * This file contains publications for the peripheralDevices, such as playout-gateway, mos-gateway and package-manager
 */

const peripheralDeviceProjection: MongoFieldSpecifierZeroes<PeripheralDevice> = {
	token: 0,
	secretSettings: 0,
}

export function registerPeripheralDevicePublications(registry: PublicationRegistry): void {
	registry.publish(
		CorelibPubSub.peripheralDevices,
		async (_context, peripheralDeviceIds: PeripheralDeviceId[] | null, token: string | undefined) => {
			check(peripheralDeviceIds, zAnyArray.nullish())

			triggerWriteAccessBecauseNoCheckNecessary()

			// If values were provided, they must have values
			if (peripheralDeviceIds && peripheralDeviceIds.length === 0) return null

			// Add the requested filter
			const selector: MongoQuery<PeripheralDevice> = {}
			if (peripheralDeviceIds) selector._id = { $in: peripheralDeviceIds }

			const projection = clone(peripheralDeviceProjection)
			if (selector._id && token) {
				// in this case, send the secretSettings:
				delete projection.secretSettings
			}
			return PeripheralDevices.findWithCursor(selector, {
				projection,
			})
		}
	)

	registry.publish(CorelibPubSub.peripheralDevicesAndSubDevices, async (_context, studioId: StudioId) => {
		triggerWriteAccessBecauseNoCheckNecessary()

		const selector: MongoQuery<PeripheralDevice> = {
			'studioAndConfigId.studioId': studioId,
		}

		// TODO - this is not correctly reactive when changing the `studioId` property of a parent device
		const parents = (await PeripheralDevices.findFetchAsync(selector, { projection: { _id: 1 } })) as Array<
			Pick<PeripheralDevice, '_id'>
		>

		return PeripheralDevices.findWithCursor(
			{
				$or: [
					{
						parentDeviceId: { $in: parents.map((i) => i._id) },
					},
					selector,
				],
			},
			{
				projection: peripheralDeviceProjection,
			}
		)
	})
	registry.publish(
		PeripheralDevicePubSub.peripheralDeviceCommands,
		async (context, deviceId: PeripheralDeviceId, token: string | undefined) => {
			await checkAccessAndGetPeripheralDevice(deviceId, token, context)

			return PeripheralDeviceCommands.findWithCursor({ deviceId: deviceId })
		}
	)
}
