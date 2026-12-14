import { PlaylistsApi } from '@sofie-automation/openapi'
import { RestGroup } from './restGroup.js'

export class PlaylistRest extends RestGroup {
	private readonly api = new PlaylistsApi(this.config)

	async activate(playlistId: string, rehearsal: boolean): Promise<void> {
		return this.call(async () => this.api.activate({ playlistId, activateRequest: { rehearsal } }))
	}

	/** Takes only while fromPartInstanceId is the live part instance, when it is given. */
	async take(playlistId: string, fromPartInstanceId?: string): Promise<void> {
		return this.call(async () => this.api.take({ playlistId, takeRequest: { fromPartInstanceId } }))
	}
}
