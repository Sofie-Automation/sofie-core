import { BaseManager } from './base.js'
import { Notification } from '#lsg-client/structures/notification.js'
import type { NotificationEntity } from '#lsg-client/contracts/entities.js'
import { SofieClient } from '#lsg-client/client/index.js'

export class NotificationManager extends BaseManager<Notification, NotificationEntity> {
	protected override readonly events = {
		create: 'notificationCreate',
		update: 'notificationUpdate',
		delete: 'notificationDelete',
	} as const

	constructor(client: SofieClient) {
		super(client, Notification)
	}

	// Only on update: a created or deleted notification has no severity to change from or to.
	protected override onUpdate(old: Notification, current: Notification): void {
		if (old.severity !== current.severity) this.emit('notificationSeverityChange', current, old.severity)
	}
}
