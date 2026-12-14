import { BaseManager } from './base.js'
import { Bucket } from '#lsg-client/structures/bucket.js'
import type { BucketEntity } from '#lsg-client/contracts/entities.js'
import { SofieClient } from '#lsg-client/client/index.js'

export class BucketManager extends BaseManager<Bucket, BucketEntity> {
	protected override readonly events = {
		create: 'bucketCreate',
		update: 'bucketUpdate',
		delete: 'bucketDelete',
	} as const

	constructor(client: SofieClient) {
		super(client, Bucket)
	}
}
