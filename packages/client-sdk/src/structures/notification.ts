import {
	NotificationDisplayTarget,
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
import type { Segment } from './segment.js'
import { SofieClient } from '#client-sdk/client/index.js'

/** A message from Sofie, like a missing media file, about a rundown, playlist, segment, part or piece. */
export class Notification extends Base<NotificationEntity> {
	/** Severity level of the notification. */
	public severity!: NotificationSeverity
	/** The message of the notification */
	public message!: string
	/**
	 * What the notification is related to, by type and ids.
	 * @internal
	 */
	private relatedTo!: NotificationObj['relatedTo']
	/** Where the notification is meant to be shown: the notification center, the header of its segment, or both. */
	public display!: NotificationDisplayTarget[]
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

	/** The kind of structure the notification is about. Known even when target isn't. */
	get targetType(): NotificationTargetType {
		return this.relatedTo.type
	}

	/**
	 * What the notification is about: a rundown, a playlist, a segment, a part or a piece.
	 * Undefined when the target is unknown, or isn't cached.
	 */
	get target(): Rundown | Playlist | Segment | Part | Piece | undefined {
		const target = this.relatedTo
		switch (target.type) {
			case NotificationTargetType.RUNDOWN:
				return this.client.rundowns.get(target.rundownId)
			case NotificationTargetType.PLAYLIST:
				return this.client.playlists.get(target.playlistId)
			case NotificationTargetType.SEGMENT:
				return this.client.segments.get(target.segmentId)
			case NotificationTargetType.PART:
				return this.client.parts.get(target.partId)
			case NotificationTargetType.PART_INSTANCE:
				return this.client.parts.getByInstanceId(target.partInstanceId)
			case NotificationTargetType.PIECE_INSTANCE:
				return this.client.pieces.getByInstanceId(target.pieceInstanceId)
		}
		return undefined
	}

	protected _applyData(data: NotificationEntity): void {
		this.severity = data.severity
		this.message = data.message
		this.relatedTo = data.relatedTo
		this.display = data.display
		this.created = data.created
		this.modified = data.modified
	}
}
