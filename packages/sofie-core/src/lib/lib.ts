import { logger } from '../logging.js'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import type { Time } from '@sofie-automation/shared-lib/dist/lib/lib'

export function getCurrentTime(): Time {
	// We assume the os does NTP syncing, at a frequent interval.
	return Date.now()
}

export interface LiveQueryHandleSync {
	stop(): void
}

/**
 * Async version of LiveQueryHandleSync
 */
export interface LiveQueryHandle {
	stop(): void | Promise<void>
}

/**
 * Replaces all invalid characters in order to make the path a valid one
 * @param path
 */
export function fixValidPath(path: string): string {
	return path.replace(/([^a-z0-9_.@()-])/gi, '_')
}

const lazyIgnoreCache: { [name: string]: NodeJS.Timeout } = {}
export function lazyIgnore(name: string, f1: () => void, t: number): void {
	// Don't execute the function f1 until the time t has passed.
	// Subsequent calls will extend the laziness and ignore the previous call

	if (lazyIgnoreCache[name]) {
		clearTimeout(lazyIgnoreCache[name])
	}
	lazyIgnoreCache[name] = setTimeout(() => {
		delete lazyIgnoreCache[name]

		try {
			f1()
		} catch (e) {
			logger.error(`Unhandled error in lazyIgnore "${name}": ${stringifyError(e)}`)
		}
	}, t)
}

/**
 * Run an async function on the next tick, logging any error
 * @param fcn The function to run
 * @param onFinally Called once the function has completed or failed
 */
export function deferAsync(fcn: () => Promise<void>, onFinally?: () => void): void {
	setImmediate(() => {
		fcn()
			.catch((e) => logger.error(stringifyError(e)))
			.finally(onFinally)
	})
}

/**
 * Wait for specified time
 * @param time
 */
export async function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms))
}
