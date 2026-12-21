import { AdLibEntity, AdLibParent, EntityType } from '#client-sdk/contracts/entities.js'
import { Base, type Serialized } from './base.js'
import type { Bucket } from './bucket.js'
import type { Package } from './package.js'
import type { Part } from './part.js'
import type { Playlist } from './playlist.js'
import { SofieClient } from '#client-sdk/client/index.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'

/** How to execute an adLib. */
export interface AdLibExecuteOptions {
	/** One of the adLib's actionType names, for a particular variation of it. */
	actionType?: string
}

/** How to execute a rundown or global adLib. */
export interface PlaylistAdLibExecuteOptions extends AdLibExecuteOptions {
	/** Options for the adLib, following its optionsSchema. */
	options?: Record<string, unknown>
}

/** The data fields of an adLib. */
export interface AdLibData {
	/** Unique id of the adLib. */
	id: string
	/** The user defined AdLib name */
	name: string
	/** The rank the blueprint gave it among the adLibs of its part, playlist or bucket. An adLib action can have none. */
	rank?: number
	/** The name of the source layer. */
	sourceLayer: string
	/** The name of the output layer. */
	outputLayer?: string
	/** The available action type names that can be used to modify the execution of the AdLib */
	actionType: AdLibEntity['actionType']
	/** Tags attached to this AdLib */
	tags?: string[]
	/** Optional arbitrary data */
	publicData?: AdLibEntity['publicData']
	/** JSON schema definition of the adLib properties that can be modified using the adLibOptions property in executeAdLib */
	optionsSchema?: string
	/** Only bucket adLibs carry it. */
	externalId?: string
	/** Fields the gateway sends beyond its schema. */
	additionalProperties?: AdLibEntity['additionalProperties']
}

/**
 * An adLib in a snapshot, in its part's `adLibs`, its playlist's `globalAdLibs` or its bucket's `adLibs`.
 * `parentRef` gives that part, playlist or bucket by id.
 */
export interface AdLibJSON extends Serialized<AdLibData> {
	/** What this adLib belongs to: a part (rundown adLib), a playlist (global adLib) or a bucket. */
	parentRef: { type: EntityType.PART | EntityType.PLAYLIST | EntityType.BUCKET; id: string }
	/** Its place among the adLibs of its part, playlist or bucket, in the order Sofie shows them. */
	order: number
}

/**
 * A rundown, global or bucket adLib: they look the same, and differ in where they live and how they're executed.
 * Every adLib is one of RundownAdLib, GlobalAdLib or BucketAdLib.
 */
export abstract class AdLib extends Base<AdLibEntity, AdLibJSON> implements AdLibData {
	/**
	 * What this adLib belongs to: a part (rundown adLib), a playlist (global adLib) or a bucket.
	 * @internal
	 */
	private parentRef!: AdLibParent
	/**
	 * Its place among the adLibs of its part, playlist or bucket, in the order Sofie shows them.
	 * @internal
	 */
	protected order!: number
	public name!: string
	public rank?: number
	public sourceLayer!: string
	public outputLayer?: string
	public actionType!: AdLibEntity['actionType']
	public tags?: string[]
	public publicData?: AdLibEntity['publicData']
	public optionsSchema?: string
	public externalId?: string
	public additionalProperties?: AdLibEntity['additionalProperties']

	constructor(client: SofieClient, data: AdLibEntity) {
		super(client)
		this.id = data.id
		this._applyData(data)
		this.observeFields()
	}

	/** Where the adLib lives: its part (rundown adLib), its playlist (global adLib) or its bucket. */
	get parent(): Part | Playlist | Bucket | undefined {
		switch (this.parentRef.type) {
			case EntityType.PART:
				return this.client.parts.get(this.parentRef.id)
			case EntityType.PLAYLIST:
				return this.client.playlists.get(this.parentRef.id)
		}
		return this.client.buckets.get(this.parentRef.id)
	}

	/** The status of the media packages this adLib uses. */
	get packages(): Package[] {
		return this.client.packages.all().filter((pkg) => pkg.pieceOrAdLib === this)
	}

	/** Executes the adLib in its playlist. */
	abstract execute(options?: AdLibExecuteOptions): Promise<void>

	/** Executes a rundown or global adLib, which Sofie finds by its id. */
	protected async executeIn(playlist: Playlist | undefined, options?: PlaylistAdLibExecuteOptions): Promise<void> {
		if (!playlist) throw new SofieActionError(`Playlist unknown for AdLib ${this.id}`)
		return this.client.rest.playlists.executeAdLib(playlist.id, this.id, options?.actionType, options?.options)
	}

	/** @internal */
	static entityOf(this: void, { parentRef, ...json }: AdLibJSON): AdLibEntity {
		return { ...json, parent: parentRef }
	}

	protected _applyData(data: AdLibEntity): void {
		this.parentRef = data.parent
		this.name = data.name
		this.order = data.order
		this.rank = data.rank
		this.sourceLayer = data.sourceLayer
		this.outputLayer = data.outputLayer
		this.actionType = data.actionType
		this.tags = data.tags
		this.publicData = data.publicData
		this.optionsSchema = data.optionsSchema
		this.externalId = data.externalId
		this.additionalProperties = data.additionalProperties
	}
}

/** An adLib of a part in a rundown. */
export class RundownAdLib extends AdLib {
	/** The part of this adLib, or undefined while it isn't known (yet). */
	override get parent(): Part | undefined {
		return super.parent as Part | undefined
	}

	/** Executes the adLib in its part's playlist. Sofie refuses it unless the playlist is active with a part on air. */
	async execute(options?: PlaylistAdLibExecuteOptions): Promise<void> {
		return this.executeIn(this.parent?.playlist, options)
	}
}

/** An adLib of the whole playlist. */
export class GlobalAdLib extends AdLib {
	/** The playlist of this adLib, or undefined while it isn't known (yet). */
	override get parent(): Playlist | undefined {
		return super.parent as Playlist | undefined
	}

	/** Executes the adLib in its playlist. Sofie refuses it unless the playlist is active with a part on air. */
	async execute(options?: PlaylistAdLibExecuteOptions): Promise<void> {
		return this.executeIn(this.parent, options)
	}
}

/** An adLib in a bucket. A bucket isn't part of any playlist, so it runs in the active one unless told otherwise. */
export class BucketAdLib extends AdLib {
	/** The bucket of this adLib, or undefined while it isn't known (yet). */
	override get parent(): Bucket | undefined {
		return super.parent as Bucket | undefined
	}

	/**
	 * Executes the adLib in the given playlist, or the active one.
	 * Sofie refuses it unless that playlist is active with a part on air.
	 */
	async execute(options?: AdLibExecuteOptions & { playlist?: Playlist }): Promise<void> {
		const playlist = options?.playlist ?? this.client.playlists.active
		if (!playlist) throw new SofieActionError('No playlist is active')
		return this.client.rest.playlists.executeBucketAdLib(
			playlist.id,
			this.requireBucket().id,
			this.requireExternalId(),
			options?.actionType
		)
	}

	/** Deletes the adLib from its bucket. */
	async delete(): Promise<void> {
		return this.client.rest.buckets.deleteAdLib(this.requireBucket().id, this.requireExternalId())
	}

	private requireBucket(): Bucket {
		if (!this.parent) throw new SofieActionError(`Bucket unknown for AdLib ${this.id}`)
		return this.parent
	}

	/** Sofie knows bucket adLibs by their external id. */
	private requireExternalId(): string {
		if (!this.externalId) throw new SofieActionError(`Bucket AdLib ${this.id} has no externalId`)
		return this.externalId
	}
}
