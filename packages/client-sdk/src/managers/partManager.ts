import { BaseManager } from './base.js'
import { Part } from '#client-sdk/structures/part.js'
import type { PartEntity } from '#client-sdk/contracts/entities.js'
import { SofieClient } from '#client-sdk/client/index.js'
import type { Unsubscribe } from '#client-sdk/contracts/eventSource.js'

/** Holds the active playlist's parts: read them with get and all. */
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

	/** The part with this instance id, or undefined if it isn't cached. Each take of a part gives it a new instance id. */
	getByInstanceId(instanceId: string): Part | undefined {
		return this.all().find((part) => part.instanceId === instanceId)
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
