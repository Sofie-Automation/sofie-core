import type { StudioEntity } from '#lsg-client/contracts/entities.js'
import { Base } from './base.js'
import type { Playlist } from './playlist.js'
import { SofieClient } from '#lsg-client/client/index.js'

export class Studio extends Base<StudioEntity> {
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

	_patch(data: StudioEntity): void {
		this._applyData(data)
		this.emit('update', this)
	}

	private _applyData(data: StudioEntity): void {
		this.name = data.name
		this.additionalProperties = data.additionalProperties
	}
}
