import type { StudioEntity } from '#client-sdk/contracts/entities.js'
import { Base } from './base.js'
import type { Playlist } from './playlist.js'
import { SofieClient } from '#client-sdk/client/index.js'

/** A studio: the room Sofie runs, with its playlists. */
export class Studio extends Base<StudioEntity> {
	/** User-presentable name for the studio installation */
	public name!: string
	/** Fields the gateway sends beyond its schema. */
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
		return this.client.playlists.all().filter((playlist) => playlist.studioId === this.id)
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

	protected _applyData(data: StudioEntity): void {
		this.name = data.name
		this.additionalProperties = data.additionalProperties
	}
}
