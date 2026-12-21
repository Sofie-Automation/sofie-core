import { vi, type Mock } from 'vitest'
// import { IngestJobFunc } from '@sofie-automation/corelib/dist/worker/ingest'
// import { StudioJobFunc } from '@sofie-automation/corelib/dist/worker/studio'
// import { StudioId } from '../../lib/collections/Studios'
import type { QueueForceClearAllCaches, QueueIngestJob, QueueStudioJob, WorkerJob } from '../worker/worker.js'

export function CreateFakeResult<T>(result: Promise<T>): WorkerJob<T> {
	return {
		complete: result,
		getTimings: Promise.resolve({
			// Note: this is mocked for typings, not for good numbers
			queueTime: 0,
			startedTime: undefined,
			finishedTime: undefined,
			completedTime: 0,
		}),
	}
}

export const QueueForceClearAllCachesSpy = vi.fn<
	(...args: Parameters<typeof QueueForceClearAllCaches>) => ReturnType<typeof QueueForceClearAllCaches>
>(async () => {
	throw new Error('Not implemented')
})
export const QueueStudioJobSpy: Mock<
	(...args: Parameters<typeof QueueStudioJob>) => ReturnType<typeof QueueStudioJob>
> = vi.fn(async () => {
	throw new Error('Not implemented')
})
export const QueueIngestJobSpy = vi.fn<
	(...args: Parameters<typeof QueueIngestJob>) => ReturnType<typeof QueueIngestJob>
>(async () => {
	throw new Error('Not implemented')
})

export const IsJobWorkerStartedSpy = vi.fn<() => boolean>(() => true)

export function setup(): any {
	return {
		isJobWorkerStarted: IsJobWorkerStartedSpy,
		QueueForceClearAllCaches: QueueForceClearAllCachesSpy,
		QueueStudioJob: QueueStudioJobSpy,
		QueueIngestJob: QueueIngestJobSpy,
	}
}
