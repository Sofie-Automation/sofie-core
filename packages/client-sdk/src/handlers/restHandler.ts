import { Configuration } from '@sofie-automation/openapi'
import type { RestApiOptions } from './types.js'
import { PlaylistRest } from './rest/playlistRest.js'
import { StudioRest } from './rest/studioRest.js'
import { BucketRest } from './rest/bucketRest.js'
import { SourceLayerRest } from './rest/sourceLayerRest.js'
import { TTimerRest } from './rest/tTimerRest.js'

const DEFAULT_URL = 'http://localhost:3000/api/v1.0'

// TODO: Support the ingest API (creating and changing rundowns, segments and parts).
// It needs whole ingest data per call: sending only changed fields would wipe the rest.
/** The REST actions, grouped like Sofie's REST API. */
export class RestHandler {
	public readonly playlists: PlaylistRest
	public readonly studios: StudioRest
	public readonly buckets: BucketRest
	public readonly sourceLayers: SourceLayerRest
	public readonly tTimers: TTimerRest

	constructor(private readonly options: RestApiOptions = {}) {
		const restConfig = new Configuration({
			basePath: this.baseUrl,
			fetchApi: options.fetch,
		})

		this.playlists = new PlaylistRest(restConfig)
		this.studios = new StudioRest(restConfig)
		this.buckets = new BucketRest(restConfig)
		this.sourceLayers = new SourceLayerRest(restConfig)
		this.tTimers = new TTimerRest(restConfig)
	}

	private get baseUrl(): string {
		// Without trailing slashes: the generated client adds one before every path.
		return String(this.options.url ?? DEFAULT_URL).replace(/\/+$/, '')
	}
}
