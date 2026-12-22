import type { RundownPlaylistId, StudioId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import type { JobContext } from '../jobs/index.js'

export async function getActiveRundownPlaylistsInStudioFromDb(
	context: JobContext,
	studioId: StudioId,
	excludeRundownPlaylistId?: RundownPlaylistId
): Promise<Array<Pick<DBRundownPlaylist, '_id' | 'name' | 'activationId'>>> {
	return context.directCollections.RundownPlaylists.findFetch(
		{
			studioId: studioId,
			activationId: { $exists: true },
			_id: {
				$ne: excludeRundownPlaylistId || protectString<RundownPlaylistId>(''),
			},
		},
		{
			projection: {
				_id: 1,
				name: 1,
				activationId: 1,
			},
		}
	)
}
