import { BaseManager } from './base.js'
import { Part } from '#lsg-client/structures/part.js'
import type { PartEntity } from '#lsg-client/contracts/entities.js'
import { SofieClient } from '#lsg-client/client/index.js'
import type { Unsubscribe } from '#lsg-client/contracts/eventSource.js'

export class PartManager extends BaseManager<Part, PartEntity> {
	protected override readonly events = {
		create: 'partCreate',
		update: 'partUpdate',
		delete: 'partDelete',
	} as const

	constructor(client: SofieClient) {
		super(client, Part)
		this.linkToParent(client.segments, 'segmentId')
	}

	/** Emits partTake whenever the active playlist's current part changes, until stopped. */
	watchTake(): Unsubscribe {
		return this.client._watchSofieChanges(
			// The instance id too: retaking the same part gives it a new instance.
			(client) => {
				const part = client.playlists.all().find((playlist) => playlist.isActive)?.currentPart
				return { part, instanceId: part?.instanceId }
			},
			({ part }, previous) => {
				if (part) this.emit('partTake', part, previous.part)
			}
		)
	}

	/** Emits partNextChange whenever the active playlist's next part changes, cleared included, until stopped. */
	watchNextChange(): Unsubscribe {
		return this.client._watchSofieChanges(
			(client) => {
				const part = client.playlists.all().find((playlist) => playlist.isActive)?.nextPart
				return { part, instanceId: part?.instanceId }
			},
			({ part }, previous) => this.emit('partNextChange', part, previous.part)
		)
	}
}
