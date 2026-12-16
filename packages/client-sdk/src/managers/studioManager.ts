import { BaseManager } from './base.js'
import { Studio } from '#client-sdk/structures/studio.js'
import type { StudioEntity } from '#client-sdk/contracts/entities.js'
import { SofieClient } from '#client-sdk/client/index.js'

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
