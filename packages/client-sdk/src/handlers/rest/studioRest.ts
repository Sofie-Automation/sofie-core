import { StudiosApi } from '@sofie-automation/openapi'
import { RestGroup } from './restGroup.js'

export class StudioRest extends RestGroup {
	private readonly api = new StudiosApi(this.config)

	async switchRouteSet(studioId: string, routeSetId: string, active: boolean): Promise<void> {
		return this.call(async () =>
			this.api.switchRouteSet({ studioId, switchRouteSetRequest: { routeSetId, active } })
		)
	}

	async reloadBaseline(studioId: string): Promise<void> {
		return this.call(async () => this.api.reloadStudioBaseline({ studioId }))
	}

	async upgradeBlueprint(studioId: string): Promise<void> {
		return this.call(async () =>
			this.api.studioAction({ studioId, studioActionRequest: { action: 'blueprintUpgrade' } })
		)
	}
}
