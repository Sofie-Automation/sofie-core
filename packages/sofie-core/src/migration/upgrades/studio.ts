import type { StudioId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { type BlueprintValidateConfigForStudioResult, StudioJobs } from '@sofie-automation/corelib/dist/worker/studio'
import type { DBStudio } from '@sofie-automation/corelib/dist/dataModel/Studio'
import { profiler } from '../../api/profiler/index.js'
import { Studios } from '../../collections/index.js'
import { logger } from '../../logging.js'
import { QueueStudioJob } from '../../worker/worker.js'
import type { BlueprintFixUpConfigMessage } from '@sofie-automation/meteor-lib/dist/api/migration'
import { SofieError } from '@sofie-automation/corelib/dist/error'

async function getStudio(studioId: StudioId): Promise<Pick<DBStudio, '_id'>> {
	const studio = (await Studios.findOneAsync(studioId, {
		projection: {
			_id: 1,
		},
	})) as Pick<DBStudio, '_id'> | undefined
	if (!studio) throw new SofieError(404, `Studio "${studioId}" not found!`)

	return studio
}

export async function fixupConfigForStudio(studioId: StudioId): Promise<BlueprintFixUpConfigMessage[]> {
	await getStudio(studioId)

	const queuedJob = await QueueStudioJob(StudioJobs.BlueprintFixUpConfigForStudio, studioId, undefined)

	const span = profiler.startSpan('queued-job')
	try {
		const res = await queuedJob.complete
		// explicitly await before returning
		return res.messages
	} finally {
		span?.end()
	}
}

export async function ignoreFixupConfigForStudio(studioId: StudioId): Promise<void> {
	await getStudio(studioId)

	const queuedJob = await QueueStudioJob(StudioJobs.BlueprintIgnoreFixUpConfigForStudio, studioId, undefined)

	const span = profiler.startSpan('queued-job')
	try {
		const res = await queuedJob.complete
		// explicitly await before returning
		return res
	} finally {
		span?.end()
	}
}

export async function validateConfigForStudio(studioId: StudioId): Promise<BlueprintValidateConfigForStudioResult> {
	await getStudio(studioId)

	const queuedJob = await QueueStudioJob(StudioJobs.BlueprintValidateConfigForStudio, studioId, undefined)

	const span = profiler.startSpan('queued-job')
	try {
		const res = await queuedJob.complete
		// explicitly await before returning
		return res
	} finally {
		span?.end()
	}
}

export async function runUpgradeForStudio(studioId: StudioId): Promise<void> {
	logger.info(`Running upgrade for Studio "${studioId}"`)
	await getStudio(studioId)

	const queuedJob = await QueueStudioJob(StudioJobs.BlueprintUpgradeForStudio, studioId, undefined)

	const span = profiler.startSpan('queued-job')
	try {
		const res = await queuedJob.complete
		// explicitly await before returning
		return res
	} finally {
		span?.end()
	}
}

export async function updateStudioBaseline(studioId: StudioId): Promise<string | false> {
	logger.info(`Running baseline update for Studio "${studioId}"`)
	await getStudio(studioId)

	const queuedJob = await QueueStudioJob(StudioJobs.UpdateStudioBaseline, studioId, undefined)

	const span = profiler.startSpan('queued-job')
	try {
		const res = await queuedJob.complete
		// explicitly await before returning
		return res
	} finally {
		span?.end()
	}
}
