import type { StudioId, WorkerId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { getStudioQueueName, type StudioJobFunc } from '@sofie-automation/corelib/dist/worker/studio'
import { getIngestQueueName, type IngestJobFunc } from '@sofie-automation/corelib/dist/worker/ingest'
import { getEventsQueueName } from '@sofie-automation/corelib/dist/worker/events'
import { logger } from '../logging.js'
import { FORCE_CLEAR_CACHES_JOB, IS_INSPECTOR_ENABLED } from '@sofie-automation/corelib/dist/worker/shared'
import { threadedClass } from '@sofie-automation/job-worker/dist/workers/threadedClass'
import { type Promisify, ThreadedClassManager, RegisterExitHandlers } from 'threadedclass'
import type { IpcJobWorker } from '@sofie-automation/job-worker/dist/ipc'
import { getRandomString } from '@sofie-automation/corelib/dist/lib'
import { getCurrentTime } from '../lib/lib.js'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import type { UserActionsLogItem } from '@sofie-automation/meteor-lib/dist/collections/UserActionsLog'
import { triggerFastTrackObserver, FastTrackObservers } from '../publications/fastTrack.js'
import type { TimelineComplete } from '@sofie-automation/corelib/dist/dataModel/Timeline'
import { fetchStudioLight } from '../optimizations.js'
import { createRequire } from 'node:module'
import * as path from 'path'
import type { LogEntry } from 'winston'
import { initializeWorkerStatus, setWorkerStatus } from './workerStatus.js'
import type { MongoQuery } from '@sofie-automation/corelib/dist/mongo'
import { parseMongoConnectionString } from '../collections/mongoConnection.js'
import { UserActionsLog } from '../collections/index.js'
import { isInTestWrite } from '../security/securityVerify.js'
import type { QueueJobOptions } from '@sofie-automation/job-worker/dist/jobs/index'
import { WorkerJobQueueManager } from './jobQueue.js'
import { isInDevelopmentMode, isInTestMode } from '../lib.js'
import { SofieError } from '@sofie-automation/corelib/dist/error'
import { setTimeout as sleep } from 'node:timers/promises'

const FREEZE_LIMIT = 1000 // how long to wait for a response to a Ping
const RESTART_TIMEOUT = 30000 // how long to wait for a restart to complete before throwing an error
const KILL_TIMEOUT = 30000 // how long to wait for a thread to terminate before throwing an error

const queueManager = new WorkerJobQueueManager()

async function fastTrackTimeline(newTimeline: TimelineComplete): Promise<void> {
	const studio = await fetchStudioLight(newTimeline._id)
	if (!studio) throw new Error(`Studio "${newTimeline._id}" was not found for timeline fast-track`)

	// Also do a fast-track for the timeline to be published faster:
	triggerFastTrackObserver(FastTrackObservers.TIMELINE, [studio._id], newTimeline)

	// Store the timelineHash to the latest UserLog,
	// so that it can be looked up later to set .gatewayDuration:
	const selector: MongoQuery<UserActionsLogItem> = {
		// Try to match the latest userActionLogItem:
		success: { $exists: false },
		// This could be improved (as it relies on that the internal execution takes no longer than 3000 ms),
		// but should be good enough for now..
		timestamp: { $gt: getCurrentTime() - 3000 },

		// Only set the timelineHash once:
		timelineHash: { $exists: false },
	}

	await UserActionsLog.updateAsync(
		selector,
		{
			$set: {
				timelineHash: newTimeline.timelineHash,
				timelineGenerated: newTimeline.generated,
			},
		},
		{ multi: false }
	)
}

async function logLine(msg: LogEntry): Promise<void> {
	logger.log(msg)
}

let worker: Promisify<IpcJobWorker> | undefined

let workerStarted = false

/** Whether the worker threads have finished starting up */
export function isJobWorkerStarted(): boolean {
	return workerStarted
}

let workerStatusId: WorkerId | undefined
let workerStopping = false
/** The startup of the worker threads, which shutdown waits for */
let workerStartup: Promise<void> | undefined

export async function startJobWorkerParent(): Promise<void> {
	if (isInTestMode()) return // Don't start the worker
	if (workerStopping) return // Shutdown has already started

	workerStartup = startJobWorkerParentInner()
	return workerStartup
}

async function startJobWorkerParentInner(): Promise<void> {
	if (isInDevelopmentMode()) {
		// Ensure meteor restarts when the _force_restart file changes
		// (n/no-missing-require disabled for this file in eslint.config.mjs, see there for why)
		try {
			createRequire(import.meta.url)('../_force_restart')
		} catch (_e) {
			// ignore
		}
	}

	const { uri: mongoUri, dbName } = parseMongoConnectionString()

	// In dev, the path is predictable. In bundled meteor the path will be different, so take it from an env variable
	let workerEntrypoint = '@sofie-automation/job-worker/dist/ipc.js'
	if (process.env.WORKER_EXEC_DIR) {
		workerEntrypoint = path.join(process.env.WORKER_EXEC_DIR, 'dist/ipc.js')
	}

	// Don't let threadedclass handle the exit signals, as it exits immediately. Shutdown stops the threads instead
	ThreadedClassManager.handleExit = RegisterExitHandlers.NO

	logger.info('Worker threads initializing')
	const workerInstanceId = `${Date.now()}_${getRandomString(4)}`
	const workerId = await initializeWorkerStatus(workerInstanceId, 'Default')
	workerStatusId = workerId
	// Startup the worker 'parent' at startup
	worker = await threadedClass<IpcJobWorker, typeof IpcJobWorker>(
		workerEntrypoint,
		'IpcJobWorker',
		[
			workerId,
			queueManager.jobFinished.bind(queueManager),
			queueManager.interruptJobStream.bind(queueManager),
			queueManager.waitForNextJob.bind(queueManager),
			queueManager.getNextJob.bind(queueManager),
			queueManager.queueJobWithoutResult.bind(queueManager),
			logLine,
			fastTrackTimeline,
			!IS_INSPECTOR_ENABLED,
		],
		{
			autoRestart: true,
			freezeLimit: IS_INSPECTOR_ENABLED ? 0 : FREEZE_LIMIT,
			restartTimeout: RESTART_TIMEOUT,
			killTimeout: KILL_TIMEOUT,
		}
	)
	// Shutdown started while the threads were being created. It stops them once this returns
	if (workerStopping) return

	ThreadedClassManager.onEvent(worker, 'error', (e0: unknown) => {
		logger.error(`Error in Worker threads IPC: ${stringifyError(e0)}`)
	})
	ThreadedClassManager.onEvent(worker, 'restarted', () => {
		logger.warn(`Worker threads restarted`)

		worker!.run(mongoUri, dbName).catch((e) => {
			logger.error(`Failed to reinit worker threads after restart: ${stringifyError(e)}`)
		})
		setWorkerStatus(workerId, true, 'restarted', true).catch((e) => {
			logger.error(`Failed to update worker threads status after restart: ${stringifyError(e)}`)
		})
	})
	ThreadedClassManager.onEvent(worker, 'thread_closed', () => {
		// Thread closed, reject all jobs
		queueManager.rejectAllRunning()

		// When shutting down, the status is updated by stopJobWorkerParent instead
		if (workerStopping) return

		setWorkerStatus(workerId, false, 'Closed').catch((e) => {
			logger.error(`Failed to update worker threads status: ${stringifyError(e)}`)
		})
	})

	await setWorkerStatus(workerId, true, 'Initializing...')

	logger.info('Worker threads starting')
	await worker.run(mongoUri, dbName)
	workerStarted = true
	await setWorkerStatus(workerId, true, 'OK')
	logger.info('Worker threads ready')
}

/**
 * Stop the worker threads, as part of shutting down.
 * Queued jobs are rejected, and running jobs are given up to drainTimeout to finish before the threads are stopped.
 */
export async function stopJobWorkerParent(drainTimeout: number): Promise<void> {
	workerStopping = true

	logger.info('Worker threads: waiting for running jobs to finish')
	const abortTimeout = new AbortController()
	const drained = await Promise.race([
		queueManager.stopAndDrain().then(() => true),
		sleep(drainTimeout, false, { signal: abortTimeout.signal }).catch(() => false),
	])
	abortTimeout.abort()
	if (!drained) logger.warn(`Worker threads: jobs still running after ${drainTimeout}ms, stopping anyway`)

	// Let any startup finish first, so that it can't create the threads or update the status after they are stopped
	await workerStartup?.catch(() => undefined)

	if (worker) {
		const stoppingWorker = worker
		worker = undefined

		logger.info('Worker threads stopping')
		await ThreadedClassManager.destroy(stoppingWorker)
		logger.info('Worker threads stopped')
	}

	// Reject anything which didn't finish in time
	queueManager.rejectAllRunning()

	if (workerStatusId) await setWorkerStatus(workerStatusId, false, 'Shut down')
}

export interface JobTimings {
	queueTime: number
	startedTime: number | undefined
	finishedTime: number | undefined
	completedTime: number
}

export interface WorkerJob<TRes> {
	/** Promise returning the result. Resolved upon completion of the job */
	complete: Promise<TRes>
	/** Promise returning the timings of an execution */
	getTimings: Promise<JobTimings>
	// abort: () => Promise<boolean> // Attempt to abort the job. Returns whether it was successful
}

/**
 * Collect all the prometheus metrics across all the worker threads
 */
export async function collectWorkerPrometheusMetrics(): Promise<string[]> {
	if (!worker) return []

	return worker.collectMetrics()
}

/**
 * Queue a force clear caches job for all workers
 * @param studioIds Studios to clear caches for
 */
export async function QueueForceClearAllCaches(studioIds: StudioId[]): Promise<void> {
	const jobs: Array<WorkerJob<any>> = []

	if (!worker) throw new SofieError(500, `Worker hasn't been initialized!`)

	// TODO - can we push these higher priority?
	const now = getCurrentTime()

	for (const studioId of studioIds) {
		// Clear studio
		jobs.push(
			queueManager.queueJobAndWrapResult(getStudioQueueName(studioId), FORCE_CLEAR_CACHES_JOB, undefined, now)
		)

		// Clear ingest
		jobs.push(
			queueManager.queueJobAndWrapResult(getIngestQueueName(studioId), FORCE_CLEAR_CACHES_JOB, undefined, now)
		)

		// Clear events
		jobs.push(
			queueManager.queueJobAndWrapResult(getEventsQueueName(studioId), FORCE_CLEAR_CACHES_JOB, undefined, now)
		)
	}

	// Wait for the completion
	await Promise.allSettled(jobs.map(async (job) => job.complete))
}

/**
 * Queue a job for a studio
 * @param jobName Job name
 * @param studioId Id of the studio
 * @param jobParameters Job payload
 * @returns Promise resolving once job has been queued successfully
 */
export async function QueueStudioJob<T extends keyof StudioJobFunc>(
	jobName: T,
	studioId: StudioId,
	jobParameters: Parameters<StudioJobFunc[T]>[0],
	options?: QueueJobOptions
): Promise<WorkerJob<ReturnType<StudioJobFunc[T]>>> {
	if (isInTestWrite()) throw new SofieError(404, 'Should not be reachable during startup tests')
	if (!studioId) throw new SofieError(500, 'Missing studioId')

	const now = getCurrentTime()
	return queueManager.queueJobAndWrapResult(getStudioQueueName(studioId), jobName, jobParameters, now, options)
}

/**
 * Merge new job data into the last pending job in the studio's queue if it has the same name,
 * otherwise enqueue a new fire-and-forget job.
 *
 * Use this instead of {@link QueueStudioJob} when events can be safely batched together and you
 * do not need to await the result (e.g. device feedback events from gateways).
 *
 * @param jobName - The job type
 * @param studioId - Id of the studio
 * @param generateData - Called to produce the job data. Receives the existing pending job's data
 *   when merging, or `null` when creating a new job. Both cases are handled by the same function.
 */
export function QueueOrUpdateStudioJob<T extends keyof StudioJobFunc>(
	jobName: T,
	studioId: StudioId,
	generateData: (existing: Parameters<StudioJobFunc[T]>[0] | null) => Parameters<StudioJobFunc[T]>[0]
): void {
	if (isInTestWrite()) throw new SofieError(404, 'Should not be reachable during startup tests')
	if (!studioId) throw new SofieError(500, 'Missing studioId')

	queueManager.mergeOrQueueJob(
		getStudioQueueName(studioId),
		jobName,
		generateData as (existing: unknown | null) => unknown
	)
}

/**
 * Queue a job for ingest
 * @param jobName Job name
 * @param studioId Id of the studio
 * @param jobParameters Job payload
 * @returns Promise resolving once job has been queued successfully
 */
export async function QueueIngestJob<T extends keyof IngestJobFunc>(
	jobName: T,
	studioId: StudioId,
	jobParameters: Parameters<IngestJobFunc[T]>[0]
): Promise<WorkerJob<ReturnType<IngestJobFunc[T]>>> {
	if (!studioId) throw new SofieError(500, 'Missing studioId')

	const now = getCurrentTime()
	return queueManager.queueJobAndWrapResult(getIngestQueueName(studioId), jobName, jobParameters, now)
}
