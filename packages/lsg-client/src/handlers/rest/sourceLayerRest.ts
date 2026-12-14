import { SourceLayersApi } from '@sofie-automation/openapi'
import { RestGroup } from './restGroup.js'

export class SourceLayerRest extends RestGroup {
	private readonly api = new SourceLayersApi(this.config)

	async recallSticky(playlistId: string, sourceLayerId: string): Promise<void> {
		return this.call(async () => this.api.recallSticky({ playlistId, sourceLayerId }))
	}
}
