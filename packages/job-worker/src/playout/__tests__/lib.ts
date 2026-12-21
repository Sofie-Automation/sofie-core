import type { RundownId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import type { DBPartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import type { DBSegment } from '@sofie-automation/corelib/dist/dataModel/Segment'
import { sortPartsInSortedSegments } from '@sofie-automation/corelib/dist/playout/playlist'
import type { JobContext } from '../../jobs/index.js'

export async function getSelectedPartInstances(
	context: JobContext,
	playlist: DBRundownPlaylist
): Promise<{
	currentPartInstance: DBPartInstance | null
	nextPartInstance: DBPartInstance | null
	previousPartInstance: DBPartInstance | null
}> {
	const [currentPartInstance, nextPartInstance, previousPartInstance] = await Promise.all([
		playlist.currentPartInfo
			? context.directCollections.PartInstances.findOne(playlist.currentPartInfo.partInstanceId)
			: null,
		playlist.nextPartInfo
			? context.directCollections.PartInstances.findOne(playlist.nextPartInfo.partInstanceId)
			: null,
		playlist.previousPartsInfo?.[0]
			? context.directCollections.PartInstances.findOne(playlist.previousPartsInfo[0].partInstanceId)
			: null,
	])

	if (currentPartInstance === undefined)
		throw new Error(`Missing currentPartInstance "${playlist.currentPartInfo?.partInstanceId}"`)
	if (nextPartInstance === undefined)
		throw new Error(`Missing nextPartInstance "${playlist.nextPartInfo?.partInstanceId}"`)
	if (previousPartInstance === undefined)
		throw new Error(`Missing previousPartInstance "${playlist.previousPartsInfo?.[0]?.partInstanceId}"`)

	return { currentPartInstance, nextPartInstance, previousPartInstance }
}

export async function getSortedPartsForRundown(context: JobContext, rundownId: RundownId): Promise<Array<DBPart>> {
	const segments: Pick<DBSegment, '_id'>[] = await context.directCollections.Segments.findFetch(
		{ rundownId: rundownId },
		{
			sort: { _rank: 1 },
			projection: { _id: 1 },
		}
	)
	const parts = await context.directCollections.Parts.findFetch({ rundownId: rundownId })

	return sortPartsInSortedSegments(parts, segments)
}
