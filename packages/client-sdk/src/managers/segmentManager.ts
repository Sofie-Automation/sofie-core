import { BaseManager } from './base.js'
import { Segment } from '#client-sdk/structures/segment.js'
import type { SegmentEntity } from '#client-sdk/contracts/entities.js'
import { SofieClient } from '#client-sdk/client/index.js'
import type { Unsubscribe } from '#client-sdk/contracts/eventSource.js'

/** Holds the active playlist's segments: read them with get and all. */
export class SegmentManager extends BaseManager<Segment, SegmentEntity> {
	protected override readonly events = {
		create: 'segmentCreate',
		update: 'segmentUpdate',
		delete: 'segmentDelete',
	} as const

	constructor(client: SofieClient) {
		super(client, Segment)
		this.linkToParent(client.rundowns, 'rundownId')
	}

	/** Emits segmentChange whenever the active playlist's current part moves into another segment, until stopped. */
	watchChange(): Unsubscribe {
		return this.client._watchSofieChanges(
			(client) => client.playlists.all().find((playlist) => playlist.isActive)?.currentSegment,
			(segment, previous) => {
				if (segment) this.emit('segmentChange', segment, previous)
			}
		)
	}
}
