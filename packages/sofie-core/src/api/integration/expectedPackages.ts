import { z } from 'zod'
import { check, zAnyArray, zPlainObject } from '../../lib/check'
import { MethodContext } from '../methodContext'
import { checkAccessAndGetPeripheralDevice } from '../../security/check'
import { ExpectedPackageStatusAPI, PackageInfo } from '@sofie-automation/blueprints-integration'
import { ExpectedPackageWorkStatus } from '@sofie-automation/corelib/dist/dataModel/ExpectedPackageWorkStatuses'
import { assertNever } from '@sofie-automation/corelib/dist/lib'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { getCurrentTime } from '../../lib/lib'
import { getPackageContainerPackageId } from '@sofie-automation/corelib/dist/dataModel/PackageContainerPackageStatus'
import { getPackageInfoId, PackageInfoDB } from '@sofie-automation/corelib/dist/dataModel/PackageInfos'
import type { MongoBulkWriteOperation } from '@sofie-automation/corelib/dist/mongo'
import { onUpdatedPackageInfo } from '../ingest/packageInfo'
import { getPackageContainerId } from '@sofie-automation/corelib/dist/dataModel/PackageContainerStatus'
import {
	ExpectedPackageId,
	ExpectedPackageWorkStatusId,
	PackageContainerId,
	PackageContainerPackageId,
	PeripheralDeviceId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import {
	ExpectedPackages,
	ExpectedPackageWorkStatuses,
	PackageContainerPackageStatuses,
	PackageContainerStatuses,
	PackageInfos,
} from '../../collections'
import { logger } from '../../logging'
import _ from 'underscore'
import { ExpectedPackageDB } from '@sofie-automation/corelib/dist/dataModel/ExpectedPackages'
import { SofieError } from '@sofie-automation/corelib/dist/error'

export namespace PackageManagerIntegration {
	export async function updateExpectedPackageWorkStatuses(
		context: MethodContext,
		deviceId: PeripheralDeviceId,
		deviceToken: string,
		changes: (
			| {
					id: ExpectedPackageWorkStatusId
					type: 'delete'
			  }
			| {
					id: ExpectedPackageWorkStatusId
					type: 'insert'
					status: ExpectedPackageStatusAPI.WorkStatus
			  }
			| {
					id: ExpectedPackageWorkStatusId
					type: 'update'
					status: Partial<ExpectedPackageStatusAPI.WorkStatus>
			  }
		)[]
	): Promise<void> {
		type FromPackage = Omit<ExpectedPackageStatusAPI.WorkBaseInfoFromPackage, 'id'> & { id: ExpectedPackageId }

		const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, deviceToken, context)
		if (!peripheralDevice.studioAndConfigId)
			throw new SofieError(400, 'Device "' + peripheralDevice._id + '" has no studio')

		const bulkChanges: MongoBulkWriteOperation<ExpectedPackageWorkStatus>[] = []
		const removedIds: ExpectedPackageWorkStatusId[] = []

		const ps: Promise<void>[] = []
		for (const change of changes) {
			check(change.id, z.string())
			check(change, zPlainObject)

			if (change.type === 'delete') {
				removedIds.push(change.id)
			} else {
				const workStatus = change.status as any as Omit<ExpectedPackageStatusAPI.WorkStatus, 'fromPackages'> & {
					fromPackages: FromPackage[]
				}

				if (change.type === 'update') {
					// Partial update only:
					bulkChanges.push({
						updateOne: {
							filter: {
								_id: change.id,
							},
							update: {
								$set: {
									...workStatus,
									modified: getCurrentTime(),
								},
							},
						},
					})
				} else if (change.type === 'insert') {
					// For inserts, we need to look up the ExpectedPackage in order to put it in the right studio:
					check(workStatus.fromPackages, zAnyArray)
					const fromPackageIds = workStatus.fromPackages.map((p) => p.id)
					if (fromPackageIds.length) {
						ps.push(
							ExpectedPackages.findOneAsync(
								{
									_id: { $in: fromPackageIds },
								},
								{
									projection: {
										_id: 1,
										studioId: 1,
									},
								}
							).then((expPackage: Pick<ExpectedPackageDB, '_id' | 'studioId'> | undefined) => {
								if (!expPackage) {
									// The ExpectedPackage was removed before this work status arrived. Skip this insert.
									logger.debug(
										`Skipping ExpectedPackageWorkStatus "${change.id}" insert because ExpectedPackages "${fromPackageIds}" were not found`
									)
									return
								}

								const doc: ExpectedPackageWorkStatus = {
									...workStatus,

									_id: change.id,
									studioId: expPackage.studioId,
									deviceId: peripheralDevice._id,

									modified: getCurrentTime(),
								}
								bulkChanges.push({
									replaceOne: {
										filter: {
											_id: change.id,
										},
										replacement: doc,
										upsert: true,
									},
								})
							})
						)
					}
				} else {
					assertNever(change)
				}
			}
		}
		if (removedIds.length) {
			bulkChanges.push({
				deleteMany: {
					filter: {
						_id: { $in: removedIds },
					},
				},
			})
		}
		await Promise.all(ps)
		if (bulkChanges.length) {
			await ExpectedPackageWorkStatuses.bulkWriteAsync(bulkChanges)
		}
	}

	export async function removeAllExpectedPackageWorkStatusOfDevice(
		context: MethodContext,
		deviceId: PeripheralDeviceId,
		deviceToken: string
	): Promise<void> {
		const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, deviceToken, context)

		await ExpectedPackageWorkStatuses.removeAsync({
			$or: _.compact([
				{ deviceId: peripheralDevice._id },
				// Since we only have one PM in a studio, we can remove everything in the studio:
				peripheralDevice.studioAndConfigId ? { studioId: peripheralDevice.studioAndConfigId.studioId } : null,
			]),
		})
	}

	export async function removeAllExpectedPackageWorkStatusOfDeviceNotInList(
		context: MethodContext,
		deviceId: PeripheralDeviceId,
		deviceToken: string,
		expectedWorkStatusIds: ExpectedPackageWorkStatusId[]
	): Promise<void> {
		const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, deviceToken, context)

		check(expectedWorkStatusIds, z.array(z.string()))

		await ExpectedPackageWorkStatuses.removeAsync({
			$or: _.compact([
				{
					deviceId: peripheralDevice._id,
					_id: { $nin: expectedWorkStatusIds },
				},
				// Since we only have one PM in a studio, we can remove everything in the studio that has a different deviceId:
				peripheralDevice.studioAndConfigId
					? { deviceId: { $ne: peripheralDevice._id }, studioId: peripheralDevice.studioAndConfigId.studioId }
					: null,
			]),
		})
	}

	export async function updatePackageContainerPackageStatuses(
		context: MethodContext,
		deviceId: PeripheralDeviceId,
		deviceToken: string,
		changes: (
			| {
					containerId: string
					packageId: string
					type: 'delete'
			  }
			| {
					containerId: string
					packageId: string
					type: 'update'
					status: ExpectedPackageStatusAPI.PackageContainerPackageStatus
			  }
		)[]
	): Promise<void> {
		const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, deviceToken, context)
		if (!peripheralDevice.studioAndConfigId)
			throw new SofieError(400, 'Device "' + peripheralDevice._id + '" has no studio')

		const studioId = peripheralDevice.studioAndConfigId.studioId

		const removedIds: PackageContainerPackageId[] = []
		const ps: Promise<unknown>[] = []
		for (const change of changes) {
			check(change.containerId, z.string())
			check(change.packageId, z.string())

			const id = getPackageContainerPackageId(
				peripheralDevice.studioAndConfigId.studioId,
				change.containerId,
				protectString<ExpectedPackageId>(change.packageId)
			)

			if (change.type === 'delete') {
				removedIds.push(id)
			} else if (change.type === 'update') {
				ps.push(
					Promise.resolve().then(async () => {
						const updateCount = await PackageContainerPackageStatuses.updateAsync(id, {
							$set: {
								status: change.status,
								modified: getCurrentTime(),
							},
						})
						if (updateCount === 0) {
							// The PackageContainerStatus doesn't exist
							// Create it on the fly:

							await PackageContainerPackageStatuses.replaceAsync({
								_id: id,
								studioId: studioId,
								containerId: change.containerId,
								deviceId: peripheralDevice._id,
								packageId: protectString<ExpectedPackageId>(change.packageId),
								status: change.status,
								modified: getCurrentTime(),
							})
						}
					})
				)
			} else {
				assertNever(change)
			}
		}
		if (removedIds.length) {
			ps.push(
				PackageContainerPackageStatuses.removeAsync({
					deviceId: peripheralDevice._id,
					_id: { $in: removedIds },
				})
			)
		}
		await Promise.all(ps)
	}
	export async function removeAllPackageContainerPackageStatusesOfDevice(
		context: MethodContext,
		deviceId: PeripheralDeviceId,
		deviceToken: string
	): Promise<void> {
		const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, deviceToken, context)

		await PackageContainerPackageStatuses.removeAsync({
			$or: _.compact([
				{ deviceId: peripheralDevice._id },
				// Since we only have one PM in a studio, we can remove everything in the studio:
				peripheralDevice.studioAndConfigId ? { studioId: peripheralDevice.studioAndConfigId.studioId } : null,
			]),
		})
	}
	export async function removeAllPackageContainerPackageStatusesOfDeviceNotInList(
		context: MethodContext,
		deviceId: PeripheralDeviceId,
		deviceToken: string,
		packageContainerPackageIdPairs: { containerId: string; packageId: string }[] // [containerId, packageId]
	): Promise<void> {
		const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, deviceToken, context)

		check(packageContainerPackageIdPairs, z.array(z.object({ containerId: z.string(), packageId: z.string() })))

		await PackageContainerPackageStatuses.removeAsync({
			$or: _.compact([
				{
					$and: _.compact([
						{ deviceId: peripheralDevice._id },
						packageContainerPackageIdPairs.length > 0
							? {
									$nor: packageContainerPackageIdPairs.map(({ containerId, packageId }) => ({
										containerId: protectString<PackageContainerId>(containerId),
										packageId: protectString<ExpectedPackageId>(packageId),
									})),
								}
							: undefined,
					]),
				},
				// Since we only have one PM in a studio, we can remove everything in the studio that has a different deviceId:
				peripheralDevice.studioAndConfigId
					? { deviceId: { $ne: peripheralDevice._id }, studioId: peripheralDevice.studioAndConfigId.studioId }
					: null,
			]),
		})
	}

	export async function updatePackageContainerStatuses(
		context: MethodContext,
		deviceId: PeripheralDeviceId,
		deviceToken: string,
		changes: (
			| {
					containerId: string
					type: 'delete'
			  }
			| {
					containerId: string
					type: 'update'
					status: ExpectedPackageStatusAPI.PackageContainerStatus
			  }
		)[]
	): Promise<void> {
		const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, deviceToken, context)
		if (!peripheralDevice.studioAndConfigId)
			throw new SofieError(400, 'Device "' + peripheralDevice._id + '" has no studio')

		const studioId = peripheralDevice.studioAndConfigId.studioId

		const removedIds: PackageContainerId[] = []
		const ps: Promise<unknown>[] = []
		for (const change of changes) {
			check(change.containerId, z.string())

			const id = getPackageContainerId(peripheralDevice.studioAndConfigId.studioId, change.containerId)

			if (change.type === 'delete') {
				removedIds.push(id)
			} else if (change.type === 'update') {
				ps.push(
					Promise.resolve().then(async () => {
						const updateCount = await PackageContainerStatuses.updateAsync(id, {
							$set: {
								status: change.status,
								modified: getCurrentTime(),
							},
						})
						if (updateCount === 0) {
							// The PackageContainerStatus doesn't exist
							// Create it on the fly:

							await PackageContainerStatuses.replaceAsync({
								_id: id,
								studioId: studioId,
								containerId: change.containerId,
								deviceId: peripheralDevice._id,
								status: change.status,
								modified: getCurrentTime(),
							})
						}
					})
				)
			} else {
				assertNever(change)
			}
		}
		if (removedIds.length) {
			ps.push(
				PackageContainerStatuses.removeAsync({
					deviceId: peripheralDevice._id,
					_id: { $in: removedIds },
				})
			)
		}
		await Promise.all(ps)
	}
	export async function removeAllPackageContainerStatusesOfDevice(
		context: MethodContext,
		deviceId: PeripheralDeviceId,
		deviceToken: string
	): Promise<void> {
		const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, deviceToken, context)

		await PackageContainerStatuses.removeAsync({
			$or: _.compact([
				{ deviceId: peripheralDevice._id },
				// Since we only have one PM in a studio, we can remove everything in the studio:
				peripheralDevice.studioAndConfigId ? { studioId: peripheralDevice.studioAndConfigId.studioId } : null,
			]),
		})
	}
	export async function removeAllPackageContainerStatusesOfDeviceNotInList(
		context: MethodContext,
		deviceId: PeripheralDeviceId,
		deviceToken: string,
		packageContainerIds: string[]
	): Promise<void> {
		const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, deviceToken, context)

		check(packageContainerIds, z.array(z.string()))

		await PackageContainerStatuses.removeAsync({
			$or: _.compact([
				{
					deviceId: peripheralDevice._id,
					containerId: { $nin: packageContainerIds },
				},
				// Since we only have one PM in a studio, we can remove everything in the studio that has a different deviceId:
				peripheralDevice.studioAndConfigId
					? { deviceId: { $ne: peripheralDevice._id }, studioId: peripheralDevice.studioAndConfigId.studioId }
					: null,
			]),
		})
	}

	export async function fetchPackageInfoMetadata(
		context: MethodContext,
		deviceId: PeripheralDeviceId,
		deviceToken: string,
		type: string,
		packageIds: ExpectedPackageId[]
	): Promise<
		Array<{ packageId: ExpectedPackageId; expectedContentVersionHash: string; actualContentVersionHash: string }>
	> {
		const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, deviceToken, context)
		check(packageIds, z.array(z.string()))
		check(type, z.string())
		if (!peripheralDevice.studioAndConfigId)
			throw new SofieError(400, 'Device "' + peripheralDevice._id + '" has no studio')

		const ids = packageIds.map((packageId) => getPackageInfoId(packageId, type))
		const packageInfos = await PackageInfos.findFetchAsync(
			{
				_id: { $in: ids },
				$or: [{ removeTime: null }, { removeTime: { $exists: false } }],
			},
			{
				projection: {
					payload: 0,
				},
			}
		)
		return packageInfos.map((packageInfo) => ({
			packageId: packageInfo.packageId,
			expectedContentVersionHash: packageInfo.expectedContentVersionHash,
			actualContentVersionHash: packageInfo.actualContentVersionHash,
		}))
	}
	export async function updatePackageInfo(
		context: MethodContext,
		deviceId: PeripheralDeviceId,
		deviceToken: string,
		type: PackageInfo.Type, // string
		packageId: ExpectedPackageId,
		expectedContentVersionHash: string,
		actualContentVersionHash: string,
		payload: unknown
	): Promise<void> {
		const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, deviceToken, context)
		check(packageId, z.string())
		check(type, z.string())
		if (!peripheralDevice.studioAndConfigId)
			throw new SofieError(400, 'Device "' + peripheralDevice._id + '" has no studio')

		const id = getPackageInfoId(packageId, type)

		const doc: PackageInfoDB = {
			_id: id,

			packageId: packageId,
			expectedContentVersionHash: expectedContentVersionHash,
			actualContentVersionHash: actualContentVersionHash,

			studioId: peripheralDevice.studioAndConfigId.studioId,

			deviceId: peripheralDevice._id,

			type: type,
			payload: payload,
		}
		await PackageInfos.replaceAsync(doc)

		await onUpdatedPackageInfo(packageId, doc)
	}
	export async function removePackageInfo(
		context: MethodContext,
		deviceId: PeripheralDeviceId,
		deviceToken: string,
		type: string,
		packageId: ExpectedPackageId,
		removeDelay?: number
	): Promise<void> {
		const peripheralDevice = await checkAccessAndGetPeripheralDevice(deviceId, deviceToken, context)
		check(packageId, z.string())
		check(type, z.string())
		if (!peripheralDevice.studioAndConfigId)
			throw new SofieError(400, 'Device "' + peripheralDevice._id + '" has no studio')

		const id = getPackageInfoId(packageId, type)

		if (removeDelay) {
			// Set a time to remove the package later:
			await PackageInfos.updateAsync(id, {
				$set: {
					removeTime: getCurrentTime() + removeDelay,
				},
			})
			logger.info(`PackageInfo remove later "${packageId}" (removeDelay: ${removeDelay})`)
		} else {
			// Remove right away:
			await PackageInfos.removeAsync(id)

			await onUpdatedPackageInfo(packageId, null) // ?
		}
	}
}
