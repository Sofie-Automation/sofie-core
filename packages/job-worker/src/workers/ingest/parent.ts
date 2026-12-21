import type { IngestWorkerChild } from './child.js'
import type { InvalidateWorkerDataCache } from '../caches.js'
import { type WorkerJobResult, WorkerParentBase, type WorkerParentBaseOptions } from '../parent-base.js'
import type { AnyLockEvent } from '../locks.js'
import { getIngestQueueName } from '@sofie-automation/corelib/dist/worker/ingest'
import { type Promisify, ThreadedClassManager } from 'threadedclass'
import { threadedClass } from '../threadedClass.js'
import { createRequire } from 'node:module'
import type { FastTrackTimelineFunc, LogLineWithSourceFunc } from '../../main.js'

const require = createRequire(import.meta.url)

const FREEZE_LIMIT = 10000 // how long to wait for a response to a Ping
const RESTART_TIMEOUT = 10000 // how long to wait for a restart to complete before throwing an error
const KILL_TIMEOUT = 10000 // how long to wait for a thread to terminate before throwing an error

export class IngestWorkerParent extends WorkerParentBase {
	readonly #thread: Promisify<IngestWorkerChild>

	private constructor(baseOptions: WorkerParentBaseOptions, thread: Promisify<IngestWorkerChild>) {
		super(baseOptions)

		this.#thread = thread
	}

	static async start(
		baseOptions: Omit<WorkerParentBaseOptions, 'queueName' | 'prettyName'>,
		mongoUri: string,
		logLine: LogLineWithSourceFunc,
		fastTrackTimeline: FastTrackTimelineFunc | null
	): Promise<IngestWorkerParent> {
		const queueName = getIngestQueueName(baseOptions.studioId)
		const prettyName = queueName

		const emitLockEvent = async (e: AnyLockEvent) => baseOptions.locksManager.handleLockEvent(queueName, e)

		const workerThread = await threadedClass<IngestWorkerChild, typeof IngestWorkerChild>(
			// threadedClass can't resolve relative paths when called from an ES module.
			// This isn't a path.join, as the file is child.ts when running from source with tsx
			require.resolve('./child.js'),
			'IngestWorkerChild',
			[baseOptions.studioId, emitLockEvent, baseOptions.jobManager.queueJob, logLine, fastTrackTimeline],
			{
				instanceName: `Ingest: ${baseOptions.studioId}`,
				autoRestart: true,
				freezeLimit: baseOptions.enableFreezeLimit ? FREEZE_LIMIT : 0,
				restartTimeout: RESTART_TIMEOUT,
				killTimeout: KILL_TIMEOUT,
			}
		)

		// create and start the worker
		const parent = new IngestWorkerParent({ ...baseOptions, queueName, prettyName }, workerThread)

		parent.registerStatusEvents(workerThread)

		parent.startWorkerLoop(mongoUri)
		return parent
	}

	protected async initWorker(mongoUri: string, dbName: string): Promise<void> {
		return this.#thread.init(mongoUri, dbName)
	}
	protected async invalidateWorkerCaches(invalidations: InvalidateWorkerDataCache): Promise<void> {
		return this.#thread.invalidateCaches(invalidations)
	}
	protected async runJobInWorker(name: string, data: unknown): Promise<WorkerJobResult> {
		return this.#thread.runJob(name, data)
	}
	protected async terminateWorkerThread(): Promise<void> {
		return ThreadedClassManager.destroy(this.#thread)
	}
	protected async restartWorkerThread(): Promise<void> {
		return ThreadedClassManager.restart(this.#thread, true)
	}
	public async workerLockChange(lockId: string, locked: boolean): Promise<void> {
		return this.#thread.lockChange(lockId, locked)
	}
	public async collectMetrics(): Promise<string> {
		return this.#thread.collectMetrics()
	}
}
