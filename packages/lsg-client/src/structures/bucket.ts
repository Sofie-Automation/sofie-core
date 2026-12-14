import type { BucketEntity } from '#lsg-client/contracts/entities.js'
import { Base } from './base.js'
import type { AdLib } from './adLib.js'
import { SofieClient } from '#lsg-client/client/index.js'

/** An adLib to import into a bucket. The blueprints of the show style turn the payload into the adLib. */
export interface BucketAdLibImport {
	/** Unique within the bucket: importing the same externalId again replaces that adLib. */
	externalId: string
	/** The show style whose blueprints process the payload. */
	showStyleBaseId: string
	name: string
	/** A hint for the blueprints on how to read the payload. */
	payloadType: string
	payload?: unknown
}

export class Bucket extends Base<BucketEntity> {
	public name!: string

	constructor(client: SofieClient, data: BucketEntity) {
		super(client)
		this.id = data.id
		this._applyData(data)
		this.observeFields()
	}

	/** The adLibs in this bucket. */
	get adLibs(): AdLib[] {
		return this.client.adLibs.childrenOf(this.id, this.client.buckets)
	}

	async delete(): Promise<void> {
		return this.client.rest.buckets.delete(this.id)
	}

	/** Deletes every adLib in this bucket. */
	async deleteAdLibs(): Promise<void> {
		return this.client.rest.buckets.deleteAdLibs(this.id)
	}

	/** Imports an adLib into this bucket, replacing the one with the same externalId. */
	async importAdLib(adLib: BucketAdLibImport): Promise<void> {
		return this.client.rest.buckets.importAdLib(this.id, adLib)
	}

	_patch(data: BucketEntity): void {
		this._applyData(data)
		this.emit('update', this)
	}

	private _applyData(data: BucketEntity): void {
		this.name = data.name
	}
}
