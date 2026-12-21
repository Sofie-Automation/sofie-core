import { SofieError, UserError } from '@sofie-automation/corelib/dist/error'
import { MetricsCounter } from '@sofie-automation/corelib/dist/prometheus'
import type { JobSpec } from '@sofie-automation/job-worker/dist/main'
import type { JobTimings, WorkerJob } from './worker'
import type { Time } from '@sofie-automation/shared-lib/dist/lib/lib'
import type { QueueJobOptions } from '@sofie-automation/job-worker/dist/jobs'
import { getRandomString } from '@sofie-automation/corelib/dist/lib'
import { logger } from '../logging'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import { getCurrentTime } from '../lib/lib'
import _ from 'underscore'

const metricsQueueTotalCounter = new MetricsCounter({
	name: 'sofie_meteor_jobqueue_queue_total',
	help: 'Number of jobs put into each worker job queues',
	labelNames: ['threadName'],
})
const metricsQueueSuccessCounter = new MetricsCounter({
	name: 'sofie_meteor_jobqueue_success',
	help: 'Number of successful jobs from each worker',
	labelNames: ['threadName'],
})
const metricsQueueErrorsCounter = new MetricsCounter({
	name: 'sofie_meteor_jobqueue_queue_errors',
	help: 'Number of failed jobs from each worker',
	labelNames: ['threadName'],
})

interface JobQueue {
	// A null job is an interruption of the queue; to ensure that something waiting is woken up
	jobsHighPriority: Array<JobEntry | null>
	jobsLowPriority: Array<JobEntry>

	/** Notify that there is a job waiting (aka worker is long-polling) */
	notifyWorker: PromiseWithResolvers<void> | null

	metricsTotal: MetricsCounter.Internal
	metricsSuccess: MetricsCounter.Internal
	metricsErrors: MetricsCounter.Internal
}

type JobCompletionHandler = (startedTime: number, finishedTime: number, err: any, result: any) => void

interface RunningJob {
	queueName: string
	completionHandler: JobCompletionHandler | null
}

interface JobEntry {
	spec: JobSpec
	/** The completionHandler is called when a job is completed. null implies "shoot-and-forget" */
	completionHandler: JobCompletionHandler | null
	/** If set, the job should not be executed before this time (used for debouncing) */
	notBefore?: Time
	/** Timer handle for waking up workers when this job becomes ready */
	debounceTimer?: NodeJS.Timeout
}

export class WorkerJobQueueManager {
	readonly #queues = new Map<string, JobQueue>()
	/** Contains all jobs that are currently being executed by a Worker. */
	readonly #runningJobs = new Map<string, RunningJob>()
	/** Set once shutdown has begun. No more jobs are accepted or handed out to the workers */
	#stopping = false
	/** Resolved once all the running jobs have finished, after shutdown has begun */
	#runningJobsDrained: PromiseWithResolvers<void> | null = null

	#getOrCreateQueue(queueName: string): JobQueue {
		let queue = this.#queues.get(queueName)
		if (!queue) {
			queue = {
				jobsHighPriority: [],
				jobsLowPriority: [],
				notifyWorker: null,
				metricsTotal: metricsQueueTotalCounter.labels(queueName),
				metricsSuccess: metricsQueueSuccessCounter.labels(queueName),
				metricsErrors: metricsQueueErrorsCounter.labels(queueName),
			}
			this.#queues.set(queueName, queue)
		}
		return queue
	}

	// eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types
	async jobFinished(id: string, startedTime: number, finishedTime: number, err: any, result: any): Promise<void> {
		const job = this.#runningJobs.get(id)
		if (job) {
			this.#runningJobs.delete(id)

			// Update metrics
			const queue = this.#queues.get(job.queueName)
			if (queue) {
				if (err) {
					queue.metricsErrors.inc()
				} else {
					queue.metricsSuccess.inc()
				}
			}

			if (job.completionHandler) {
				const error = err
					? UserError.tryFromJSON(err) || SofieError.tryFromJSON(err) || new Error(err)
					: undefined
				job.completionHandler(startedTime, finishedTime, error, result)
			}

			this.#checkRunningJobsDrained()
		}
	}
	/** This is called by each Worker Thread, when it is idle and wants another job */
	async waitForNextJob(queueName: string): Promise<void> {
		const queue = this.#getOrCreateQueue(queueName)
		const now = getCurrentTime()

		// Helper to check if a job is ready to execute
		const isJobReady = (job: JobEntry | null): boolean => {
			if (!job) return true // null jobs (interrupts) are always "ready"
			return !job.notBefore || job.notBefore <= now
		}

		// Check if there is a ready job waiting
		if (queue.jobsHighPriority.some(isJobReady) || queue.jobsLowPriority.some(isJobReady)) {
			return
		}
		// No ready job, do a long-poll

		// Already a worker waiting? Reject it, as we replace it
		if (queue.notifyWorker) {
			const oldNotify = queue.notifyWorker

			setImmediate(() => {
				try {
					// Notify the worker in the background
					oldNotify.reject(new Error('new workerThread, replacing the old'))
				} catch (_e) {
					// Ignore
				}
			})
		}

		// Wait to be notified about a job
		queue.notifyWorker = Promise.withResolvers()
		return queue.notifyWorker.promise
	}
	/** This is called by each Worker Thread, when it thinks there is a job to execute */
	async getNextJob(queueName: string): Promise<JobSpec | null> {
		const queue = this.#getOrCreateQueue(queueName)
		const now = getCurrentTime()

		// Helper to check if a job is ready to execute
		const isJobReady = (job: JobEntry | null): boolean => {
			if (!job) return true // null jobs (interrupts) are always "ready"
			return !job.notBefore || job.notBefore <= now
		}

		// Prefer high priority jobs - find first ready job
		const highPriorityIndex = queue.jobsHighPriority.findIndex(isJobReady)
		if (highPriorityIndex !== -1) {
			const job = queue.jobsHighPriority.splice(highPriorityIndex, 1)[0]
			if (job) {
				this.#runningJobs.set(job.spec.id, {
					queueName,
					completionHandler: job.completionHandler,
				})
				return job.spec
			}
			// null job (interrupt) - return null
			return null
		}

		// Check low priority jobs
		const lowPriorityIndex = queue.jobsLowPriority.findIndex(isJobReady)
		if (lowPriorityIndex !== -1) {
			const job = queue.jobsLowPriority.splice(lowPriorityIndex, 1)[0]
			this.#runningJobs.set(job.spec.id, {
				queueName,
				completionHandler: job.completionHandler,
			})
			return job.spec
		}

		// No ready job
		return null
	}
	/** This is called when something restarts, to ensure the `queue.notifyWorker` doesnt get stuck */
	async interruptJobStream(queueName: string): Promise<void> {
		// Check if there is a job waiting:
		const queue = this.#getOrCreateQueue(queueName)
		if (queue.notifyWorker) {
			const oldNotify = queue.notifyWorker
			queue.notifyWorker = null

			setImmediate(() => {
				try {
					// Notify the worker in the background
					oldNotify.resolve()
				} catch (_e) {
					// Ignore
				}
			})
		} else {
			// There should be a worker waiting, its `getNextJob` might not have reached us yet
			// So we push a `null` job at the start so that it interrupts immediately
			queue.jobsHighPriority.unshift(null)
		}
	}

	async queueJobWithoutResult(
		queueName: string,
		jobName: string,
		jobData: unknown,
		options: QueueJobOptions | undefined
	): Promise<void> {
		this.#queueJobInner(
			queueName,
			{
				spec: {
					id: getRandomString(),
					name: jobName,
					data: jobData,
				},
				completionHandler: null,
			},
			options
		)
	}

	queueJobAndWrapResult<TRes>(
		queueName: string,
		jobName: string,
		jobData: unknown,
		now: Time,
		options?: QueueJobOptions
	): WorkerJob<TRes> {
		const jobId = getRandomString()
		const { result, completionHandler } = generateCompletionHandler<TRes>(jobId, now)

		this.#queueJobInner(
			queueName,
			{
				spec: {
					id: jobId,
					name: jobName,
					data: jobData,
				},
				completionHandler: completionHandler,
			},
			options
		)

		return result
	}

	#queueJobInner(queueName: string, jobToQueue: JobEntry, options?: QueueJobOptions): void {
		const queue = this.#getOrCreateQueue(queueName)

		if (this.#stopping) {
			logger.warn(`Rejecting job "${jobToQueue.spec.name}" in queue "${queueName}", as Sofie is shutting down`)
			this.#rejectJob(queue, jobToQueue)
			return
		}
		const isLowPriority = options?.lowPriority ?? false
		const debounceTime = options?.debounce

		// Debounce: check if an identical job is already queued in either priority queue
		if (debounceTime) {
			const matchJob = (job: JobEntry | null): job is JobEntry =>
				job !== null && job.spec.name === jobToQueue.spec.name && _.isEqual(job.spec.data, jobToQueue.spec.data)

			// Check high priority queue
			const existingHighPriorityIndex = queue.jobsHighPriority.findIndex(matchJob)
			if (existingHighPriorityIndex !== -1) {
				// Job exists in high priority - just extend the notBefore time
				const existingJob = queue.jobsHighPriority[existingHighPriorityIndex] as JobEntry
				existingJob.notBefore = getCurrentTime() + debounceTime

				logger.debug(`Debounced duplicate job "${jobToQueue.spec.name}" in queue "${queueName}" (extended)`)
				this.#scheduleDebounceWakeup(queue, existingJob)
				return
			}

			// Check low priority queue
			const existingLowPriorityIndex = queue.jobsLowPriority.findIndex(matchJob)
			if (existingLowPriorityIndex !== -1) {
				const existingJob = queue.jobsLowPriority[existingLowPriorityIndex]
				if (isLowPriority) {
					// Job exists in low priority, new job is also low priority - just extend notBefore
					existingJob.notBefore = getCurrentTime() + debounceTime

					logger.debug(`Debounced duplicate job "${jobToQueue.spec.name}" in queue "${queueName}" (extended)`)
					this.#scheduleDebounceWakeup(queue, existingJob)
					return
				} else {
					// Job exists in low priority, but new job is high priority - upgrade it
					queue.jobsLowPriority.splice(existingLowPriorityIndex, 1)
					existingJob.notBefore = getCurrentTime() + debounceTime
					queue.jobsHighPriority.push(existingJob)
					logger.debug(
						`Debounced duplicate job "${jobToQueue.spec.name}" in queue "${queueName}" (upgraded to high priority)`
					)
					this.#scheduleDebounceWakeup(queue, existingJob)
					return
				}
			}

			// No existing job found, set notBefore on the new job
			jobToQueue.notBefore = getCurrentTime() + debounceTime
		}

		// Queue the job based on priority
		if (isLowPriority) {
			queue.jobsLowPriority.push(jobToQueue)
		} else {
			queue.jobsHighPriority.push(jobToQueue)
		}

		queue.metricsTotal.inc()

		// If there is a worker waiting to pick up a job
		if (jobToQueue.notBefore) {
			// Schedule a wakeup for when the debounce time expires
			this.#scheduleDebounceWakeup(queue, jobToQueue)
		} else {
			// Ensure a waiting worker is notified
			this.#notifyWorker(queue)
		}
	}

	#scheduleDebounceWakeup(queue: JobQueue, job: JobEntry): void {
		// Clear any existing timer for this job to avoid accumulating timers
		if (job.debounceTimer) {
			clearTimeout(job.debounceTimer)
			delete job.debounceTimer
		}

		if (job.notBefore) {
			const delay = Math.max(0, job.notBefore - getCurrentTime())
			job.debounceTimer = setTimeout(() => {
				delete job.debounceTimer
				// Ensure a waiting worker is notified
				this.#notifyWorker(queue)
			}, delay)
		}
	}

	#notifyWorker(queue: JobQueue): void {
		if (queue.notifyWorker) {
			const notify = queue.notifyWorker

			// Worker is about to be notified, so clear the handle:
			queue.notifyWorker = null
			setImmediate(() => {
				try {
					// Notify the worker in the background
					notify.resolve()
				} catch (e) {
					// Queue failed
					logger.error(`Error in notifyWorker: ${stringifyError(e)}`)
				}
			})
		}
	}

	rejectAllRunning(): void {
		const now = getCurrentTime()
		for (const job of this.#runningJobs.values()) {
			const queue = this.#queues.get(job.queueName)
			if (queue) queue.metricsErrors.inc()

			if (job.completionHandler) {
				job.completionHandler(now, now, new Error('Thread closed'), null)
			}
		}
		this.#runningJobs.clear()

		this.#checkRunningJobsDrained()
	}

	/**
	 * Stop the queues, as part of shutting down.
	 * Jobs which have not started are rejected, as are any new jobs. Running jobs are left to finish.
	 * @returns Resolves once all the running jobs have finished
	 */
	async stopAndDrain(): Promise<void> {
		this.#stopping = true

		for (const [queueName, queue] of this.#queues) {
			const pendingJobs = [...queue.jobsHighPriority, ...queue.jobsLowPriority].filter(
				(job): job is JobEntry => job !== null
			)
			queue.jobsHighPriority.length = 0
			queue.jobsLowPriority.length = 0

			if (pendingJobs.length) {
				logger.warn(
					`Rejecting ${pendingJobs.length} queued jobs in queue "${queueName}", as Sofie is shutting down`
				)
			}
			for (const job of pendingJobs) {
				this.#rejectJob(queue, job)
			}
		}

		this.#runningJobsDrained ??= Promise.withResolvers()
		const drained = this.#runningJobsDrained.promise
		this.#checkRunningJobsDrained()
		return drained
	}

	#rejectJob(queue: JobQueue, job: JobEntry): void {
		if (job.debounceTimer) {
			clearTimeout(job.debounceTimer)
			delete job.debounceTimer
		}

		queue.metricsErrors.inc()

		if (job.completionHandler) {
			const now = getCurrentTime()
			job.completionHandler(now, now, new Error('Sofie is shutting down'), null)
		}
	}

	#checkRunningJobsDrained(): void {
		if (this.#runningJobsDrained && this.#runningJobs.size === 0) {
			this.#runningJobsDrained.resolve()
		}
	}

	/**
	 * Merge new data into the last pending job in the queue if it has the given name,
	 * otherwise enqueue a new fire-and-forget job.
	 *
	 * This prevents queue flooding when high-frequency events arrive: as long as the tail job
	 * has not yet been picked up by the worker, incoming data is merged into it in-place.
	 * Once the worker starts executing it or another jobName gets queued, the next call will enqueue a fresh job.
	 *
	 * @param queueName - The target queue
	 * @param jobName - The job type name to match against
	 * @param generateData - Called to produce job data. Receives the existing job's data when
	 *   merging into a tail job, or `null` when creating a new job.
	 */
	mergeOrQueueJob(queueName: string, jobName: string, generateData: (existing: unknown | null) => unknown): void {
		if (this.#stopping) {
			logger.warn(`Dropping job "${jobName}" in queue "${queueName}", as Sofie is shutting down`)
			return
		}

		const queue = this.#getOrCreateQueue(queueName)

		// Only inspect the very last entry. Scanning further back would risk updating a job in the
		// middle of the queue, breaking the ordering guarantee relative to other job types.
		const tail = queue.jobsHighPriority[queue.jobsHighPriority.length - 1]
		if (tail && tail.spec.name === jobName) {
			// Merge into the existing tail job in-place
			tail.spec.data = generateData(tail.spec.data)
			logger.debug(`Merged events into existing "${jobName}" job in queue "${queueName}"`)
		} else {
			// Tail is absent, already picked up, or a different job type — push a new job
			const entry: JobEntry = {
				spec: {
					id: getRandomString(),
					name: jobName,
					data: generateData(null),
				},
				completionHandler: null,
			}
			queue.jobsHighPriority.push(entry)
			queue.metricsTotal.inc()
			logger.debug(`Enqueued new "${jobName}" job in queue "${queueName}"`)
			this.#notifyWorker(queue)
		}
	}
}

function generateCompletionHandler<TRes>(
	jobId: string,
	queueTime: Time
): { result: WorkerJob<TRes>; completionHandler: JobCompletionHandler } {
	// logger.debug(`Queued job #${job.id} of "${name}" to "${queue.name}"`)

	const complete = Promise.withResolvers<TRes>()
	const getTimings = Promise.withResolvers<JobTimings>()

	// TODO: Worker - timeouts

	/** The handler is called upon a completion */
	const completionHandler: JobCompletionHandler = (startedTime: number, finishedTime: number, err: any, res: any) => {
		try {
			if (err) {
				logger.debug(`Completed job #${jobId} with error`)
				complete.reject(err)
			} else {
				logger.debug(`Completed job #${jobId} with success`)
				complete.resolve(res)
			}
		} catch (e) {
			logger.error(`Job completion failed: ${stringifyError(e)}`)
		}

		try {
			getTimings.resolve({
				queueTime,
				startedTime,

				finishedTime,
				completedTime: getCurrentTime(),
			})
		} catch (e) {
			logger.error(`Job timing resolve failed: ${stringifyError(e)}`)
		}
	}

	return {
		result: {
			complete: complete.promise,
			getTimings: getTimings.promise,
		},
		completionHandler,
	}
}
