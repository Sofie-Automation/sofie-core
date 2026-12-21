import { z } from 'zod'
import { check } from '../lib/check.js'
import { StatusCode } from '@sofie-automation/blueprints-integration'
import { deferAsync, getCurrentTime } from '../lib/lib.js'
import type { NewExternalMessageQueueAPI } from '@sofie-automation/meteor-lib/dist/api/ExternalMessageQueue'
import { type StatusObject, setSystemStatus } from '../systemStatus/systemStatus.js'
import { MethodContextAPI, type MethodContext } from './methodContext.js'
import type { ExternalMessageQueueObjId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { ExternalMessageQueue } from '../collections/index.js'
import type { ExternalMessageQueueObj } from '@sofie-automation/corelib/dist/dataModel/ExternalMessageQueue'
import type { MongoQuery } from '@sofie-automation/corelib/dist/mongo'
import type { UserPermissions } from '@sofie-automation/meteor-lib/dist/userPermissions'
import { assertConnectionHasOneOfPermissions } from '../security/auth.js'
import { SofieError } from '@sofie-automation/corelib/dist/error'

const USER_PERMISSIONS_FOR_EXTERNAL_MESSAGES: Array<keyof UserPermissions> = ['configure', 'studio', 'service']

let updateExternalMessageQueueStatusTimeout: NodeJS.Timeout | null = null
function updateExternalMessageQueueStatus(): void {
	if (!updateExternalMessageQueueStatusTimeout) {
		updateExternalMessageQueueStatusTimeout = setTimeout(() => {
			updateExternalMessageQueueStatusTimeout = null
			deferAsync(async () => {
				const query: MongoQuery<ExternalMessageQueueObj> = {
					sent: { $not: { $gt: 0 } },
					tryCount: { $gt: 3 },
				}

				// TODO - limit the fields of this query
				const messagesOnQueueCount = await ExternalMessageQueue.countDocuments(query)
				let status: StatusObject = {
					statusCode: StatusCode.GOOD,
				}
				if (messagesOnQueueCount > 0) {
					const messagesOnQueueExample = await ExternalMessageQueue.findOneAsync(query)
					status = {
						statusCode: StatusCode.WARNING_MAJOR,
						messages: [
							`There are ${messagesOnQueueCount} unsent messages on queue (one of the unsent messages has the error message: "${
								messagesOnQueueExample?.errorMessage
							}", to receiver "${messagesOnQueueExample?.type}", "${JSON.stringify(
								messagesOnQueueExample?.receiver
							)}")`,
						],
					}
				}
				setSystemStatus('External Message queue', status)
			})
		}, 5000)
	}
}

export async function startExternalMessageQueueStatusMonitor(): Promise<void> {
	await ExternalMessageQueue.observeChanges(
		{
			sent: { $not: { $gt: 0 } },
			tryCount: { $gt: 3 },
		},
		{
			added: updateExternalMessageQueueStatus,
			changed: updateExternalMessageQueueStatus,
			removed: updateExternalMessageQueueStatus,
		}
	)

	updateExternalMessageQueueStatus()
	// triggerdoMessageQueue(5000)
}

async function removeExternalMessage(context: MethodContext, messageId: ExternalMessageQueueObjId): Promise<void> {
	check(messageId, z.string())

	assertConnectionHasOneOfPermissions(context.connection, ...USER_PERMISSIONS_FOR_EXTERNAL_MESSAGES)

	// TODO - is this safe? what if it is in the middle of execution?
	await ExternalMessageQueue.removeAsync(messageId)
}
async function toggleHold(context: MethodContext, messageId: ExternalMessageQueueObjId): Promise<void> {
	check(messageId, z.string())

	assertConnectionHasOneOfPermissions(context.connection, ...USER_PERMISSIONS_FOR_EXTERNAL_MESSAGES)

	const existingMessage = await ExternalMessageQueue.findOneAsync(messageId)
	if (!existingMessage) throw new SofieError(404, `ExternalMessage "${messageId}" not found!`)

	await ExternalMessageQueue.updateAsync(messageId, {
		$set: {
			hold: !existingMessage.hold,
		},
	})
}
async function retry(context: MethodContext, messageId: ExternalMessageQueueObjId): Promise<void> {
	check(messageId, z.string())

	assertConnectionHasOneOfPermissions(context.connection, ...USER_PERMISSIONS_FOR_EXTERNAL_MESSAGES)

	const existingMessage = await ExternalMessageQueue.findOneAsync(messageId)
	if (!existingMessage) throw new SofieError(404, `ExternalMessage "${messageId}" not found!`)

	const tryGap = getCurrentTime() - 1 * 60 * 1000
	await ExternalMessageQueue.updateAsync(messageId, {
		$set: {
			manualRetry: true,
			hold: false,
			errorFatal: false,
			lastTry:
				existingMessage.lastTry !== undefined && existingMessage.lastTry > tryGap
					? tryGap
					: existingMessage.lastTry,
		},
	})
	// triggerdoMessageQueue(1000)
}
export class ServerExternalMessageQueueAPI extends MethodContextAPI implements NewExternalMessageQueueAPI {
	async remove(messageId: ExternalMessageQueueObjId): Promise<void> {
		return removeExternalMessage(this, messageId)
	}
	async toggleHold(messageId: ExternalMessageQueueObjId): Promise<void> {
		return toggleHold(this, messageId)
	}
	async retry(messageId: ExternalMessageQueueObjId): Promise<void> {
		return retry(this, messageId)
	}
}
