import type { Logger } from 'winston'
import type { WebSocket } from 'ws'
import { literal } from '@sofie-automation/shared-lib/dist/lib/lib'
import { WebSocketTopicBase, type WebSocketTopic } from '../wsHandler.js'
import type { CollectionHandlers } from '../liveStatusServer.js'
import {
	type DBNotificationObj,
	DBNotificationTargetType,
} from '@sofie-automation/corelib/dist/dataModel/Notifications'
import type { UISegmentNote } from '@sofie-automation/corelib/dist/dataModel/Notes'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import type { StudioId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { PickKeys } from '@sofie-automation/shared-lib/dist/lib/types'
import { toNotificationStatus, toSegmentNoteNotificationStatus } from './helpers/notification/toNotificationStatus.js'
import type { NotificationObj } from '@sofie-automation/live-status-gateway-api'

const THROTTLE_PERIOD_MS = 100

const PLAYLIST_KEYS = ['studioId'] as const
type Playlist = PickKeys<DBRundownPlaylist, typeof PLAYLIST_KEYS>

export interface NotificationsEvent {
	event: 'notifications'
	activeNotifications: NotificationObj[]
}

export class NotificationsTopic extends WebSocketTopicBase implements WebSocketTopic {
	private _notifications: DBNotificationObj[] = []
	private _segmentNotes: UISegmentNote[] = []
	private _studioId: StudioId | undefined
	/** When each segment note was first seen, for those without timestamps */
	private _segmentNotesFirstSeen = new Map<string, number>()

	constructor(logger: Logger, handlers: CollectionHandlers) {
		super(NotificationsTopic.name, logger, THROTTLE_PERIOD_MS)

		handlers.notificationsHandler.subscribe(this.onNotificationsUpdate)
		handlers.segmentNotesHandler.subscribe(this.onSegmentNotesUpdate)
		handlers.playlistHandler.subscribe(this.onPlaylistUpdate, PLAYLIST_KEYS)
	}

	sendStatus(subscribers: Iterable<WebSocket>): void {
		const activeNotifications: NotificationObj[] = []

		for (const notification of this._notifications) {
			// Notifications for PartInstances are included in the resolved segment notes
			if (
				notification.relatedTo.type === DBNotificationTargetType.PARTINSTANCE ||
				notification.relatedTo.type === DBNotificationTargetType.PIECEINSTANCE
			)
				continue

			const status = toNotificationStatus(notification)
			if (status) activeNotifications.push(status)
		}

		if (this._studioId) {
			for (const segmentNote of this._segmentNotes) {
				const id = String(segmentNote._id)
				let firstSeen = this._segmentNotesFirstSeen.get(id)
				if (firstSeen === undefined) {
					firstSeen = Date.now()
					this._segmentNotesFirstSeen.set(id, firstSeen)
				}

				activeNotifications.push(toSegmentNoteNotificationStatus(segmentNote, this._studioId, firstSeen))
			}
		}

		const message = literal<NotificationsEvent>({
			event: 'notifications',
			activeNotifications,
		})

		this.sendMessage(subscribers, message)
	}

	private onNotificationsUpdate = (notifications: DBNotificationObj[] | undefined): void => {
		this.logUpdateReceived('notifications')
		this._notifications = notifications ?? []
		this.throttledSendStatusToAll()
	}

	private onSegmentNotesUpdate = (segmentNotes: UISegmentNote[] | undefined): void => {
		this.logUpdateReceived('segmentNotes')
		this._segmentNotes = segmentNotes ?? []

		// Forget the notes which have gone
		const currentIds = new Set(this._segmentNotes.map((note) => String(note._id)))
		for (const id of this._segmentNotesFirstSeen.keys()) {
			if (!currentIds.has(id)) this._segmentNotesFirstSeen.delete(id)
		}

		this.throttledSendStatusToAll()
	}

	private onPlaylistUpdate = (playlist: Playlist | undefined): void => {
		this.logUpdateReceived('playlist')
		this._studioId = playlist?.studioId
		this.throttledSendStatusToAll()
	}
}
