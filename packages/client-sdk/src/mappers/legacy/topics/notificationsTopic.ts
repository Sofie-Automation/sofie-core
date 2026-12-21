import type { NotificationsEvent } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType } from '#client-sdk/contracts/entities.js'
import type { Snapshot } from '#client-sdk/mappers/legacy/snapshot.js'
import { TopicMapper } from '#client-sdk/mappers/legacy/topicMapper.js'

/** The notifications that are active right now. */
export class NotificationsTopic extends TopicMapper<'notifications'> {
	constructor() {
		super('notifications', [EntityType.NOTIFICATION])
	}

	protected map({ activeNotifications }: NotificationsEvent, snapshot: Snapshot): void {
		for (const notification of activeNotifications) {
			snapshot.add(EntityType.NOTIFICATION, { ...notification, id: notification._id }, {})
		}
	}
}
