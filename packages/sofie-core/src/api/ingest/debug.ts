import { z } from 'zod'
import { check } from '../../lib/check.js'
import { RundownPlaylists, Rundowns, Segments } from '../../collections/index.js'
import { logger } from '../../logging.js'
import { runIngestOperation } from './lib.js'
import { IngestJobs } from '@sofie-automation/corelib/dist/worker/ingest'
import { QueueStudioJob } from '../../worker/worker.js'
import { StudioJobs } from '@sofie-automation/corelib/dist/worker/studio'
import type { RundownPlaylistId, SegmentId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { MeteorDebugMethod } from '../../methods.js'
import { SofieError } from '@sofie-automation/corelib/dist/error'

export const ingestDebugMethods: { [key: string]: MeteorDebugMethod } = {
	/**
	 * Simulate a 'Reload from NRCS' for the specified playlist
	 */
	debug_playlistRunBlueprints: async (rundownPlaylistId: RundownPlaylistId) => {
		try {
			check(rundownPlaylistId, z.string())

			const playlist = await RundownPlaylists.findOneAsync(rundownPlaylistId)
			if (!playlist) throw new Error('Playlist not found')

			const job = await QueueStudioJob(StudioJobs.RegeneratePlaylist, playlist.studioId, {
				playlistId: playlist._id,
			})
			await job.complete
		} catch (e) {
			logger.error(e)
			throw e
		}
	},
	/**
	 * Simulate a 'Reload from NRCS' for a particular segment in a rundown
	 * Getting the segmentId is tricky, but can be done by either inspecting the DOM, or the mongo database
	 */
	debug_segmentRunBlueprints: async (segmentId: SegmentId) => {
		check(segmentId, z.string())

		const segment = await Segments.findOneAsync(segmentId)
		if (!segment) throw new SofieError(404, 'Segment not found')
		const rundown = await Rundowns.findOneAsync(segment.rundownId)
		if (!rundown) throw new SofieError(404, 'Rundown not found')

		await runIngestOperation(rundown.studioId, IngestJobs.RegenerateSegment, {
			rundownExternalId: rundown.externalId,
			segmentExternalId: segment.externalId,
		})
	},
}
