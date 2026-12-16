import {
	NotificationObj,
	NotificationSeverity,
	NotificationTargetType,
} from '@sofie-automation/live-status-gateway-api/dist'
import type { NotificationEntity } from '#client-sdk/contracts/entities.js'
import { Base } from './base.js'
import type { Part } from './part.js'
import type { Piece } from './piece.js'
import type { Playlist } from './playlist.js'
import type { Rundown } from './rundown.js'
import { SofieClient } from '#client-sdk/client/index.js'

export class Notification extends Base<NotificationEntity> {
	public severity!: NotificationSeverity
	public message!: string
	public relatedTo!: NotificationObj['relatedTo']
	/** When the notification was created (Unix timestamp, ms). */
	public created!: number
	/** When the notification last changed (Unix timestamp, ms). */
	public modified?: number

	constructor(client: SofieClient, data: NotificationEntity) {
		super(client)
		this.id = data.id
		this._applyData(data)
		this.observeFields()
	}

	/**
	 * What the notification is about: a rundown, a playlist, a part or a piece.
	 * Parts and pieces are found by their instance id. Undefined when the target is unknown, or isn't cached.
	 */
	get target(): Rundown | Playlist | Part | Piece | undefined {
		const target = this.relatedTo
		switch (target.type) {
			case NotificationTargetType.RUNDOWN:
				return this.client.rundowns.get(target.rundownId)
			case NotificationTargetType.PLAYLIST:
				return this.client.playlists.get(target.playlistId)
			case NotificationTargetType.PART_INSTANCE:
				return this.client.parts.all().find((part) => part.instanceId === target.partInstanceId)
			case NotificationTargetType.PIECE_INSTANCE:
				return this.client.pieces.all().find((piece) => piece.instanceId === target.pieceInstanceId)
		}
		return undefined
	}

	_patch(data: NotificationEntity): void {
		this._applyData(data)
		this.emit('update', this)
	}

	private _applyData(data: NotificationEntity): void {
		this.severity = data.severity
		this.message = data.message
		this.relatedTo = data.relatedTo
		this.created = data.created
		this.modified = data.modified
	}
}
