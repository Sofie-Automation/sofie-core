import type { BucketsEvent } from '@sofie-automation/live-status-gateway-api/dist'
import { AdLibParent, EntityType } from '#client-sdk/contracts/entities.js'
import type { Snapshot } from '#client-sdk/mappers/legacy/snapshot.js'
import { TopicMapper } from '#client-sdk/mappers/legacy/topicMapper.js'

/** The buckets of the studio and the adLibs in them. */
export class BucketsTopic extends TopicMapper<'buckets'> {
	constructor() {
		super('buckets', [EntityType.BUCKET, EntityType.AD_LIB])
	}

	protected map({ buckets }: BucketsEvent, snapshot: Snapshot): void {
		for (const { adLibs, ...bucket } of buckets) {
			snapshot.add(EntityType.BUCKET, bucket, {})
			const parent: AdLibParent = { type: EntityType.BUCKET, id: bucket.id }
			// The gateway sends each bucket's adLibs in Sofie's order: the index is the adLib's order.
			for (const [order, adLib] of adLibs.entries()) {
				snapshot.add(EntityType.AD_LIB, { ...adLib, order, parent }, { parent })
			}
		}
	}
}
