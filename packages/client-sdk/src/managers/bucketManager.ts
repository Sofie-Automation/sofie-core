import { BaseManager } from './base.js'
import { Bucket } from '#client-sdk/structures/bucket.js'
import type { BucketEntity } from '#client-sdk/contracts/entities.js'
import { SofieClient } from '#client-sdk/client/index.js'
import type { Studio } from '#client-sdk/structures/studio.js'

/** Holds the buckets: read them with get and all, and add one with create. */
export class BucketManager extends BaseManager<Bucket, BucketEntity> {
	protected override readonly events = {
		create: 'bucketCreate',
		update: 'bucketUpdate',
		delete: 'bucketDelete',
	} as const

	constructor(client: SofieClient) {
		super(client, Bucket)
	}

	/** Creates a bucket in the studio, and resolves with it once the LSG has sent it. */
	async create(name: string, studio: Studio): Promise<Bucket> {
		const id = await this.client.rest.buckets.create(studio.id, name)
		return this.arrivalOf(id)
	}
}
