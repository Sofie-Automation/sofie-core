import { BucketsApi } from '@sofie-automation/openapi'
import { RestGroup } from './restGroup.js'
import { SofieActionError } from './sofieActionError.js'
import type { BucketAdLibImport } from '#lsg-client/structures/bucket.js'

export class BucketRest extends RestGroup {
	private readonly api = new BucketsApi(this.config)

	/** Returns the new bucket's id. */
	async create(studioId: string, name: string): Promise<string> {
		const response = await this.callForResponse(async () => this.api.addBucket({ bucketBase: { studioId, name } }))
		if (typeof response.result !== 'string')
			throw new SofieActionError('Sofie created the bucket without returning its id')
		return response.result
	}

	async delete(bucketId: string): Promise<void> {
		return this.call(async () => this.api.deleteBucket({ bucketId }))
	}

	async deleteAdLibs(bucketId: string): Promise<void> {
		return this.call(async () => this.api.deleteBucketAdlibs({ bucketId }))
	}

	async deleteAdLib(bucketId: string, externalId: string): Promise<void> {
		return this.call(async () => this.api.deleteBucketAdlib({ bucketId, externalId }))
	}

	async importAdLib(bucketId: string, adLib: BucketAdLibImport): Promise<void> {
		return this.call(async () => this.api.importBucketAdlib({ bucketId, importAdlib: adLib }))
	}
}
