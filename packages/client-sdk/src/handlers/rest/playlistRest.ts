import { PlaylistsApi } from '@sofie-automation/openapi'
import { RestGroup } from './restGroup.js'

export class PlaylistRest extends RestGroup {
	private readonly api = new PlaylistsApi(this.config)

	async activate(playlistId: string, rehearsal: boolean): Promise<void> {
		return this.call(async () => this.api.activate({ playlistId, activateRequest: { rehearsal } }))
	}

	async activateAdLibTesting(playlistId: string, rundownId: string): Promise<void> {
		return this.call(async () => this.api.activateAdlibTesting({ playlistId, rundownId }))
	}

	async deactivate(playlistId: string): Promise<void> {
		return this.call(async () => this.api.deactivate({ playlistId }))
	}

	async setNextPart(playlistId: string, partId: string): Promise<void> {
		return this.call(async () => this.api.setNextPart({ playlistId, setNextPartRequest: { partId } }))
	}

	async setNextSegment(playlistId: string, segmentId: string): Promise<void> {
		return this.call(async () => this.api.setNextSegment({ playlistId, setNextSegmentRequest: { segmentId } }))
	}

	async queueNextSegment(playlistId: string, segmentId: string): Promise<void> {
		return this.call(async () => this.api.queueNextSegment({ playlistId, queueNextSegmentRequest: { segmentId } }))
	}

	async executeAdLib(
		playlistId: string,
		adLibId: string,
		actionType?: string,
		adLibOptions?: Record<string, unknown>
	): Promise<void> {
		return this.call(async () =>
			this.api.executeAdLib({ playlistId, executeAdLibRequest: { adLibId, actionType, adLibOptions } })
		)
	}

	async executeBucketAdLib(
		playlistId: string,
		bucketId: string,
		externalId: string,
		actionType?: string
	): Promise<void> {
		return this.call(async () =>
			this.api.executeBucketAdLib({ playlistId, executeBucketAdLibRequest: { bucketId, externalId, actionType } })
		)
	}

	async moveNextPart(playlistId: string, delta: number): Promise<void> {
		return this.call(async () => this.api.moveNextPart({ playlistId, moveNextPartRequest: { delta } }))
	}

	async moveNextSegment(playlistId: string, delta: number, ignoreQuickLoop?: boolean): Promise<void> {
		return this.call(async () =>
			this.api.moveNextSegment({ playlistId, moveNextSegmentRequest: { delta, ignoreQuickLoop } })
		)
	}

	async reset(playlistId: string): Promise<void> {
		return this.call(async () => this.api.resetPlaylist({ playlistId }))
	}

	async reload(playlistId: string): Promise<void> {
		return this.call(async () => this.api.reloadPlaylist({ playlistId }))
	}

	async clearSourceLayers(playlistId: string, sourceLayerIds: string[]): Promise<void> {
		return this.call(async () =>
			this.api.clearSourceLayers({ playlistId, clearSourceLayersRequest: { sourceLayerIds } })
		)
	}

	/** Takes only while fromPartInstanceId is the live part instance, when it is given. */
	async take(playlistId: string, fromPartInstanceId?: string): Promise<void> {
		return this.call(async () => this.api.take({ playlistId, takeRequest: { fromPartInstanceId } }))
	}
}
