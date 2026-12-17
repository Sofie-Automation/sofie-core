import { ResolvedRundown } from '@sofie-automation/live-status-gateway-api/dist'
import type { RundownEntity } from '#client-sdk/contracts/entities.js'
import { Base, type Serialized } from './base.js'
import type { Playlist } from './playlist.js'
import type { Part } from './part.js'
import type { Notification, NotificationJSON } from './notification.js'
import type { Segment, SegmentJSON } from './segment.js'
import { SofieClient } from '#client-sdk/client/index.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'

/** The data fields of a rundown. */
export interface RundownData {
	/** Unique id of the rundown. */
	id: string
	/** Id normally sourced from the ingest system */
	externalId: string
	/** User-presentable name of the rundown */
	name: string
	/** Rank for ordering */
	rank: number
	/** Optional description */
	description?: string
	/** Optional arbitrary data */
	publicData?: ResolvedRundown['publicData']
}

/** A rundown in a snapshot, in its playlist's `rundowns`, with its segments and notifications. Its playlist is given by id. */
export interface RundownJSON extends Serialized<RundownData> {
	/** Id of the playlist this rundown belongs to. */
	playlistId: string
	/** The segments of this rundown. */
	segments: SegmentJSON[]
	/** The notifications about this rundown. */
	notifications: NotificationJSON[]
}

/** A rundown of a playlist, made of segments. */
export class Rundown extends Base<RundownEntity, RundownJSON> implements RundownData {
	/**
	 * Id of the playlist this rundown belongs to.
	 * @internal
	 */
	private playlistId!: string
	public externalId!: string
	public name!: string
	public rank!: number
	public description?: string
	public publicData?: ResolvedRundown['publicData']

	constructor(client: SofieClient, data: RundownEntity) {
		super(client)
		this.id = data.id
		this._applyData(data)
		this.observeFields()
	}

	/** The playlist this rundown belongs to, or undefined while it isn't known (yet). */
	get playlist(): Playlist | undefined {
		return this.client.playlists.get(this.playlistId)
	}

	/** The segments in this rundown, sorted by rank. */
	get segments(): Segment[] {
		return this.client.segments.childrenOf(this.id)
	}

	/** All parts in this rundown, in show order. */
	get parts(): Part[] {
		return this.segments.flatMap((segment) => segment.parts)
	}

	/** Whether the live part is in this rundown. */
	get isLive(): boolean {
		return this.segments.some((segment) => segment.isLive)
	}

	/** Whether the next part is in this rundown. */
	get isNext(): boolean {
		return this.segments.some((segment) => segment.isNext)
	}

	/** The notifications about this rundown itself. See notificationsWithChildren for those about what is in it too. */
	get notifications(): Notification[] {
		return this.client.notifications.all().filter((notification) => notification.target === this)
	}

	/** The notifications about this rundown, and about each of its segments and everything in them. */
	get notificationsWithChildren(): Notification[] {
		return [...this.notifications, ...this.segments.flatMap((segment) => segment.notificationsWithChildren)]
	}

	/** Starts AdLib testing in this rundown. See Playlist.activateAdLibTesting. */
	async activateAdLibTesting(): Promise<void> {
		const playlist = this.playlist
		if (!playlist) throw new SofieActionError(`Playlist unknown for Rundown ${this.id}`)
		return playlist.activateAdLibTesting(this)
	}

	/** Makes the first playable part of this rundown's first playable segment the next part. See Segment.setAsNext. */
	async setAsNext(): Promise<void> {
		return this.firstSegment.setAsNext()
	}

	/** Takes the first playable part of this rundown's first playable segment on air. See Segment.take. */
	async take(): Promise<void> {
		return this.firstSegment.take()
	}

	/** The segment the rundown starts with, for the actions that start the rundown: the first playable one, never AdLib testing. */
	private get firstSegment(): Segment {
		const segment = this.segments.find((candidate) => candidate.isPlayable && !candidate.isAdLibTesting)
		if (!segment) throw new SofieActionError(`Rundown ${this.id} has no playable segments`)
		return segment
	}

	protected override contained(): Record<string, Base[]> {
		return { segments: this.segments, notifications: this.notifications }
	}

	/** @internal */
	static entityOf(
		this: void,
		{ segments: _segments, notifications: _notifications, ...json }: RundownJSON
	): RundownEntity {
		return json
	}

	protected _applyData(data: RundownEntity): void {
		this.playlistId = data.playlistId
		this.externalId = data.externalId
		this.name = data.name
		this.rank = data.rank
		this.description = data.description
		this.publicData = data.publicData
	}
}
