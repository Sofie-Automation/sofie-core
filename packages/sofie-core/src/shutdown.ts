import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import { logger } from './logging.js'

/** How long to give the whole shutdown, before exiting anyway. Kept below the default kubernetes grace period of 30s */
const SHUTDOWN_TIMEOUT = 25_000
/** How long to give running jobs to finish, before stopping the worker threads anyway. Kept well within SHUTDOWN_TIMEOUT */
export const JOB_DRAIN_TIMEOUT = 15_000
/**
 * A repeated signal within this time is the same request to stop, not a second one.
 * Ctrl+C in a terminal signals the whole process group, and wrappers such as `tsx watch` then pass it on as well.
 */
const DUPLICATE_SIGNAL_WINDOW = 500

/**
 * Handle SIGTERM/SIGINT by running shutdown, then exiting.
 * A second (deliberate) signal, or the shutdown taking longer than SHUTDOWN_TIMEOUT, exits immediately.
 */
export function registerShutdownHandler(shutdown: () => Promise<void>): void {
	let shuttingDownSince: number | undefined

	const onSignal = (signal: NodeJS.Signals) => {
		if (shuttingDownSince !== undefined) {
			if (performance.now() - shuttingDownSince < DUPLICATE_SIGNAL_WINDOW) return

			logger.warn(`Received ${signal} while shutting down, exiting immediately`)
			// eslint-disable-next-line n/no-process-exit
			process.exit(1)
		}
		shuttingDownSince = performance.now()

		logger.info(`Received ${signal}, shutting down`)

		setTimeout(() => {
			logger.error(`Shutdown did not complete within ${SHUTDOWN_TIMEOUT}ms, exiting`)
			// eslint-disable-next-line n/no-process-exit
			process.exit(1)
		}, SHUTDOWN_TIMEOUT).unref()

		shutdown().then(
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
