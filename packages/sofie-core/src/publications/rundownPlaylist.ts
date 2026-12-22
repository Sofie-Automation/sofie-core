import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { RundownPlaylists } from '../collections/index.js'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import { MeteorPubSub } from '@sofie-automation/meteor-lib/dist/api/pubsub'
import type { RundownPlaylistId, StudioId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { check, zAnyArray } from '../lib/check.js'
import type { MongoQuery } from '@sofie-automation/corelib/dist/mongo'
import { triggerWriteAccessBecauseNoCheckNecessary } from '../security/securityVerify.js'
import type { PublicationRegistry } from '../publicationRegistry.js'

export function registerRundownPlaylistPublications(registry: PublicationRegistry): void {
	registry.publish(
		CorelibPubSub.rundownPlaylists,
		async (
			_context,
			rundownPlaylistIds: RundownPlaylistId[] | null,
			studioIds: StudioId[] | null,
			_token: string | undefined
		) => {
			check(rundownPlaylistIds, zAnyArray.nullish())
			check(studioIds, zAnyArray.nullish())

			triggerWriteAccessBecauseNoCheckNecessary()

			// If values were provided, they must have values
			if (rundownPlaylistIds && rundownPlaylistIds.length === 0) return null
			if (studioIds && studioIds.length === 0) return null

			// Add the requested filter
			const selector: MongoQuery<DBRundownPlaylist> = {}
			if (rundownPlaylistIds) selector._id = { $in: rundownPlaylistIds }
			if (studioIds) selector.studioId = { $in: studioIds }

			return RundownPlaylists.findWithCursor(selector)
		}
	)

	registry.publish(MeteorPubSub.rundownPlaylistForStudio, async (_context, studioId: StudioId, isActive: boolean) => {
		triggerWriteAccessBecauseNoCheckNecessary()

		const selector: MongoQuery<DBRundownPlaylist> = {
			studioId,
		}

		if (isActive) {
			selector.activationId = { $exists: true }
		} else {
			selector.activationId = { $exists: false }
		}

		return RundownPlaylists.findWithCursor(selector)
	})
}
