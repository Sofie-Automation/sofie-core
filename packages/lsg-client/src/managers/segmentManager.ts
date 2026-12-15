import { BaseManager } from './base.js'
import { Segment } from '#lsg-client/structures/segment.js'
import type { SegmentEntity } from '#lsg-client/contracts/entities.js'
import { SofieClient } from '#lsg-client/client/index.js'
import type { Unsubscribe } from '#lsg-client/contracts/eventSource.js'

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
