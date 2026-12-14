import { ResolvedRundown } from '@sofie-automation/live-status-gateway-api/dist'
import type { RundownEntity } from '#lsg-client/contracts/entities.js'
import { Base } from './base.js'
import type { Playlist } from './playlist.js'
import type { Part } from './part.js'
import type { Segment } from './segment.js'
import { SofieClient } from '#lsg-client/client/index.js'
import { SofieActionError } from '#lsg-client/handlers/rest/sofieActionError.js'

export class Rundown extends Base<RundownEntity> {
	public playlistId!: string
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

	/** Takes the first playable part of this rundown's first playable segment on air. See Playlist.take. */
	async take(): Promise<void> {
		const playlist = this.playlist
		if (!playlist) throw new SofieActionError(`Playlist unknown for Rundown ${this.id}`)
		await this.firstSegment.setAsNext()
		return playlist.take()
	}

	/** The segment the rundown starts with, for the actions that start the rundown: the first playable one, never AdLib testing. */
	private get firstSegment(): Segment {
		const segment = this.segments.find((candidate) => candidate.isPlayable && !candidate.isAdLibTesting)
		if (!segment) throw new SofieActionError(`Rundown ${this.id} has no playable segments`)
		return segment
	}

	_patch(data: RundownEntity): void {
		this._applyData(data)
		this.emit('update', this)
	}

	private _applyData(data: RundownEntity): void {
		this.playlistId = data.playlistId
		this.externalId = data.externalId
		this.name = data.name
		this.rank = data.rank
		this.description = data.description
		this.publicData = data.publicData
	}
}
