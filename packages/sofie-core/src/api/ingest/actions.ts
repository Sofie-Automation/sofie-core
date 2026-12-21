import { getPeripheralDeviceFromRundown, runIngestOperation } from './lib.js'
import { MOSDeviceActions } from './mosDevice/actions.js'
import { TriggerReloadDataResponse } from '@sofie-automation/meteor-lib/dist/api/userActions'
import { GenericDeviceActions } from './genericDevice/actions.js'
import { PeripheralDeviceType } from '@sofie-automation/corelib/dist/dataModel/PeripheralDevice'
import { IngestJobs } from '@sofie-automation/corelib/dist/worker/ingest'
import { assertNever } from '@sofie-automation/corelib/dist/lib'
import type { VerifiedRundownForUserAction } from '../../security/check.js'
import { logger } from '../../logging.js'
import { SofieError } from '@sofie-automation/corelib/dist/error'

/*
This file contains actions that can be performed on an ingest-device
*/
export namespace IngestActions {
	/**
	 * Trigger a reload of a rundown
	 */
	export async function reloadRundown(rundown: VerifiedRundownForUserAction): Promise<TriggerReloadDataResponse> {
		const rundownSourceType = rundown.source.type
		switch (rundown.source.type) {
			case 'snapshot':
				throw new SofieError(400, `Cannot reload a snapshot rundown`)
			case 'http': {
				await runIngestOperation(rundown.studioId, IngestJobs.RegenerateRundown, {
					rundownExternalId: rundown.externalId,
				})

				return TriggerReloadDataResponse.COMPLETED
			}
			case 'restApi': {
				const resyncUrl = rundown.source.resyncUrl
				fetch(resyncUrl, { method: 'POST' })
					.then(() => {
						logger.info(`Reload rundown: resync request sent to "${resyncUrl}"`)
					})
					.catch((error) => {
						if (error.cause.code === 'ECONNREFUSED' || error.cause.code === 'ENOTFOUND') {
							logger.error(
								`Reload rundown: could not establish connection with "${resyncUrl}" (${error.cause.code})`
							)
							return
						}
						logger.error(
							`Reload rundown: error occured while sending resync request to "${resyncUrl}", message: ${error.message}, cause: ${JSON.stringify(error.cause)}`
						)
					})

				return TriggerReloadDataResponse.WORKING
			}
			case 'testing': {
				await runIngestOperation(rundown.studioId, IngestJobs.CreateAdlibTestingRundownForShowStyleVariant, {
					showStyleVariantId: rundown.showStyleVariantId,
				})

				return TriggerReloadDataResponse.COMPLETED
			}
			case 'nrcs': {
				const device = await getPeripheralDeviceFromRundown(rundown)

				// The Rundown.orphaned flag will be reset by the response update

				// TODO: refactor this into something nicer perhaps?
				if (device.type === PeripheralDeviceType.MOS) {
					return MOSDeviceActions.reloadRundown(device, rundown)
				} else if (
					device.type === PeripheralDeviceType.SPREADSHEET ||
					device.type === PeripheralDeviceType.INEWS
				) {
					return GenericDeviceActions.reloadRundown(device, rundown)
				} else {
					throw new SofieError(400, `The device ${device._id} does not support the method "reloadRundown"`)
				}
			}
			default:
				assertNever(rundown.source)
				throw new SofieError(400, `Cannot reload rundown from source "${rundownSourceType}"`)
		}
	}
}
