import { Configuration } from '@sofie-automation/openapi'
import { ConnectionOptions } from './types.js'
import { PlaylistRest } from './rest/playlistRest.js'
import { StudioRest } from './rest/studioRest.js'
import { BucketRest } from './rest/bucketRest.js'
import { SourceLayerRest } from './rest/sourceLayerRest.js'
import { TTimerRest } from './rest/tTimerRest.js'

// TODO: Support the ingest API (creating and changing rundowns, segments and parts).
// It needs whole ingest data per call: sending only changed fields would wipe the rest.
/** The REST actions, grouped like Sofie's REST API. */
export class RestHandler {
	public readonly playlists: PlaylistRest
	public readonly studios: StudioRest
	public readonly buckets: BucketRest
	public readonly sourceLayers: SourceLayerRest
	public readonly tTimers: TTimerRest

	constructor(private readonly config: ConnectionOptions) {
		const restConfig = new Configuration({
			basePath: this.baseUrl,
		})

		this.playlists = new PlaylistRest(restConfig)
		this.studios = new StudioRest(restConfig)
		this.buckets = new BucketRest(restConfig)
		this.sourceLayers = new SourceLayerRest(restConfig)
		this.tTimers = new TTimerRest(restConfig)
	}

	private get baseUrl(): string {
		const protocol: string = this.config.useSSL ? 'https://' : 'http://'
		const port: number = this.config.port ?? 3000
		return `${protocol}${this.config.host}:${port}/api/v1.0/`
	}
}
