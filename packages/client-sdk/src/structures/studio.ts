import type { StudioEntity } from '#client-sdk/contracts/entities.js'
import { Base, type Serialized } from './base.js'
import type { Playlist } from './playlist.js'
import { SofieClient } from '#client-sdk/client/index.js'

/** The data fields of a studio. */
export interface StudioData {
	/** Unique id of the studio. */
	id: string
	/** User-presentable name for the studio installation */
	name: string
	/** Fields the gateway sends beyond its schema. */
	additionalProperties?: StudioEntity['additionalProperties']
}

/** A studio in a snapshot, in `ClientJSON.studios`. Playlists refer to it by `studioId`. */
export interface StudioJSON extends Serialized<StudioData> {}

/** A studio: the room Sofie runs, with its playlists. */
export class Studio extends Base<StudioEntity, StudioJSON> implements StudioData {
	public name!: string
	public additionalProperties?: StudioEntity['additionalProperties']

	constructor(client: SofieClient, data: StudioEntity) {
		super(client)
		this.id = data.id
		this._applyData(data)
		this.observeFields()
	}

	/**
	 * The playlists of this studio, as the studio topic lists them.
	 * Not a strict parent link: playlists from the resolvedPlaylist topic alone don't know their studio.
	 */
	get playlists(): Playlist[] {
		return this.client.playlists.all().filter((playlist) => playlist.studio === this)
	}

	/** Activates or deactivates one of the studio's route sets. */
	async switchRouteSet(routeSetId: string, active: boolean): Promise<void> {
		return this.client.rest.studios.switchRouteSet(this.id, routeSetId, active)
	}

	/** Regenerates the studio's baseline. Sofie refuses it while a playlist in the studio is active. */
	async reloadBaseline(): Promise<void> {
		return this.client.rest.studios.reloadBaseline(this.id)
	}

	/** Runs the blueprint upgrades of the studio. */
	async upgradeBlueprint(): Promise<void> {
		return this.client.rest.studios.upgradeBlueprint(this.id)
	}

	/** @internal */
	static entityOf(this: void, json: StudioJSON): StudioEntity {
		return json
	}

	protected _applyData(data: StudioEntity): void {
		this.name = data.name
		this.additionalProperties = data.additionalProperties
	}
}
