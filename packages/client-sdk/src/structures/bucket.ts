import type { BucketEntity } from '#client-sdk/contracts/entities.js'
import { Base, type Serialized } from './base.js'
import type { AdLib, AdLibJSON } from './adLib.js'
import { SofieClient } from '#client-sdk/client/index.js'

/** An adLib to import into a bucket. The blueprints of the show style turn the payload into the adLib. */
export interface BucketAdLibImport {
	/** Unique within the bucket: importing the same externalId again replaces that adLib. */
	externalId: string
	/** The show style whose blueprints process the payload. */
	showStyleBaseId: string
	/** The adLib's name, as shown in the bucket. */
	name: string
	/** A hint for the blueprints on how to read the payload. */
	payloadType: string
	/** The data the blueprints turn into the adLib, read as payloadType says. */
	payload?: unknown
}

/** The data fields of a bucket. */
export interface BucketData {
	/** Unique id of the bucket. */
	id: string
	/** The user defined bucket name */
	name: string
}

/** A bucket in a snapshot, in `ClientJSON.buckets`, with its adLibs. */
export interface BucketJSON extends Serialized<BucketData> {
	/** The adLibs in this bucket. */
	adLibs: AdLibJSON[]
}

/** A bucket of adLibs in a studio, kept outside any rundown, for the operator to run any time. */
export class Bucket extends Base<BucketEntity, BucketJSON> implements BucketData {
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

	/** Deletes this bucket. */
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

	protected override contained(): Record<string, Base[]> {
		return { adLibs: this.adLibs }
	}

	/** @internal */
	static entityOf(this: void, { adLibs: _adLibs, ...json }: BucketJSON): BucketEntity {
		return json
	}

	protected _applyData(data: BucketEntity): void {
		this.name = data.name
	}
}
