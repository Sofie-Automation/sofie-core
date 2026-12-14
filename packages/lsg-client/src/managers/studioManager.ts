import { BaseManager } from './base.js'
import { Studio } from '#lsg-client/structures/studio.js'
import type { StudioEntity } from '#lsg-client/contracts/entities.js'
import { SofieClient } from '#lsg-client/client/index.js'

export class StudioManager extends BaseManager<Studio, StudioEntity> {
	protected override readonly events = {
		create: 'studioCreate',
		update: 'studioUpdate',
		delete: 'studioDelete',
	} as const

	constructor(client: SofieClient) {
		super(client, Studio)
	}
}
