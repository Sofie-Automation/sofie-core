import type { Server as HttpServer } from 'node:http'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import { logger } from './logging'
import type { DdpConnectionRegistry } from './ddp-server/ConnectionRegistry'
import { stopJobWorkerParent } from './worker/worker'
import { waitForConnectionCloseCleanups } from './Connections'
import { closeMongo } from './collections/mongoConnection'
import { stopAllCollectionChangeFeeds } from './collections/changeStream/collectionChangeFeed'

/** How long to give the whole shutdown, before exiting anyway. Kept below the default kubernetes grace period of 30s */
const SHUTDOWN_TIMEOUT = 25_000
/** How long to give running jobs to finish, before stopping the worker threads anyway */
const JOB_DRAIN_TIMEOUT = 15_000

export interface ShutdownTargets {
	/** The http server, if it has been created yet */
	httpServer: HttpServer | undefined
	ddpConnections: DdpConnectionRegistry
}

/**
 * Handle SIGTERM/SIGINT by shutting down gracefully, then exiting.
 * A second signal, or the shutdown taking longer than SHUTDOWN_TIMEOUT, exits immediately.
 */
export function registerShutdownHandler(getTargets: () => ShutdownTargets): void {
	let shuttingDown = false

	const onSignal = (signal: NodeJS.Signals) => {
		if (shuttingDown) {
			logger.warn(`Received ${signal} while shutting down, exiting immediately`)
			// eslint-disable-next-line n/no-process-exit
			process.exit(1)
		}
		shuttingDown = true

		logger.info(`Received ${signal}, shutting down`)

		setTimeout(() => {
			logger.error(`Shutdown did not complete within ${SHUTDOWN_TIMEOUT}ms, exiting`)
			// eslint-disable-next-line n/no-process-exit
			process.exit(1)
		}, SHUTDOWN_TIMEOUT).unref()

		shutdown(getTargets()).then(
			() => {
				logger.info('Shutdown complete')
				// eslint-disable-next-line n/no-process-exit
				process.exit(0)
			},
			(e) => {
				logger.error(`Error during shutdown: ${stringifyError(e)}`)
				// eslint-disable-next-line n/no-process-exit
				process.exit(1)
			}
		)
	}

	process.on('SIGTERM', onSignal)
	process.on('SIGINT', onSignal)
}

async function shutdown({ httpServer, ddpConnections }: ShutdownTargets): Promise<void> {
	// Stop accepting new connections. Existing ones stay open, so that clients still receive the results of running jobs
	let httpServerClosed: Promise<void> | undefined
	if (httpServer?.listening) {
		logger.info('Shutdown: no longer accepting new connections')
		httpServerClosed = new Promise<void>((resolve) => httpServer.close(() => resolve()))
		httpServer.closeIdleConnections()
	}

	await stopJobWorkerParent(JOB_DRAIN_TIMEOUT)

	logger.info(`Shutdown: closing ${ddpConnections.size} DDP connections`)
	ddpConnections.closeAll()
	// Closing the connections marks their devices as offline, which needs to complete before mongo is closed
	await waitForConnectionCloseCleanups()

	if (httpServer && httpServerClosed) {
		logger.info('Shutdown: closing remaining http connections')
		httpServer.closeAllConnections()
		await httpServerClosed
	}

	logger.info('Shutdown: stopping change feeds')
	await stopAllCollectionChangeFeeds()

	logger.info('Shutdown: disconnecting from MongoDB')
	await closeMongo()
}
