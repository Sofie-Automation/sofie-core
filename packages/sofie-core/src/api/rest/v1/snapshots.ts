import { z } from 'zod'
import type { SnapshotId, RundownPlaylistId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { check } from '../../../lib/check.js'
import type { APIFactory, APIRegisterHook, ServerAPIContext } from './types.js'
import { logger } from '../../../logging.js'
import { storeRundownPlaylistSnapshot, storeSystemSnapshot } from '../../snapshot.js'
import { makeIdempotent, makeRateLimited } from './middlewares.js'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { playlistSnapshotOptionsFrom, systemSnapshotOptionsFrom } from './typeConversion.js'
import {
	type APIPlaylistSnapshotOptions,
	APISnapshotType,
	type APISystemSnapshotOptions,
	type SnapshotsRestAPI,
} from '../../../lib/rest/v1/index.js'
import { ClientAPI } from '@sofie-automation/meteor-lib/dist/api/client'
import { checkAccessToPlaylist } from '../../../security/check.js'
import type { DDPClientConnection } from '../../../ddp-server/types.js'
import { SofieError } from '@sofie-automation/corelib/dist/error'

export class SnapshotsServerAPI implements SnapshotsRestAPI {
	constructor(private context: ServerAPIContext) {}

	async storeSystemSnapshot(
		connection: DDPClientConnection,
		_event: string,
		options: APISystemSnapshotOptions
	): Promise<ClientAPI.ClientResponse<SnapshotId>> {
		check(options.reason, z.string())
		return ClientAPI.responseSuccess(
			await storeSystemSnapshot(
				this.context.getMethodContext(connection),
				systemSnapshotOptionsFrom(options),
				options.reason
			)
		)
	}

	async storePlaylistSnapshot(
		connection: DDPClientConnection,
		_event: string,
		options: APIPlaylistSnapshotOptions
	): Promise<ClientAPI.ClientResponse<SnapshotId>> {
		const playlistId = protectString<RundownPlaylistId>(options.rundownPlaylistId)
		check(playlistId, z.string())
		check(options.reason, z.string())
		const access = await checkAccessToPlaylist(connection, playlistId)
		return ClientAPI.responseSuccess(
			await storeRundownPlaylistSnapshot(access, playlistSnapshotOptionsFrom(options), options.reason)
		)
	}
}

class SnapshotsAPIFactory implements APIFactory<SnapshotsRestAPI> {
	createServerAPI(context: ServerAPIContext): SnapshotsRestAPI {
		return new SnapshotsServerAPI(context)
	}
}

const SNAPSHOT_RESOURCE = 'snapshot'

export function registerRoutes(registerRoute: APIRegisterHook<SnapshotsRestAPI>): void {
	const snapshotsApiFactory = new SnapshotsAPIFactory()

	registerRoute<never, APISystemSnapshotOptions | APIPlaylistSnapshotOptions, SnapshotId>(
		'post',
		'/snapshots',
		new Map(),
		snapshotsApiFactory,
		makeRateLimited(
			makeIdempotent(async (serverAPI, connection, event, _params, body) => {
				if (body.snapshotType === APISnapshotType.SYSTEM) {
					logger.info(`API POST: Store System Snapshot`)
					return await serverAPI.storeSystemSnapshot(connection, event, body)
				} else if (body.snapshotType === APISnapshotType.PLAYLIST) {
					logger.info(`API POST: Store Playlist Snapshot`)
					return await serverAPI.storePlaylistSnapshot(connection, event, body)
				}
				throw new SofieError(400, `Invalid snapshot type`)
			}),
			SNAPSHOT_RESOURCE
		)
	)
}
