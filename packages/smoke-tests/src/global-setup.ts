import { setTimeout } from 'node:timers/promises'
import { setupGateways } from './gateways.js'
import { baseURL, compose, getCoreLogs, usesDocker } from './target.js'

const STARTUP_TIMEOUT_MS = 120_000

export default async function globalSetup(): Promise<void> {
	if (usesDocker) {
		// Clear out anything left behind by an aborted run, so that every run starts on an empty database
		compose(['down', '--volumes', '--remove-orphans'], { quiet: true })
		// Never build here: the images under test must be the ones already built (and in CI, the ones which get published)
		compose(['up', '--detach', '--wait', '--quiet-pull', '--no-build'])
	}

	try {
		await waitForServer()
		// Only the gateways of the docker stack are ours to configure
		if (usesDocker) await setupGateways()
	} catch (e) {
		if (usesDocker) console.error(`Sofie Core logs:\n${getCoreLogs()}`)
		throw e
	}
}

/** Wait until Sofie Core answers its health endpoint. Any response will do, the status is checked by a test */
async function waitForServer(): Promise<void> {
	// Bounds the requests and the waits between them too, so nothing can outlive it
	const deadline = AbortSignal.timeout(STARTUP_TIMEOUT_MS)
	let lastError: unknown
	while (!deadline.aborted) {
		if (usesDocker && !isCoreRunning()) throw new Error('The Sofie Core container exited during startup')

		try {
			const response = await fetch(new URL('/health', baseURL), { signal: deadline })
			await response.body?.cancel()
			return
		} catch (e) {
			if (!deadline.aborted) lastError = e
		}
		await setTimeout(1000, undefined, { signal: deadline }).catch(() => undefined)
	}
	throw new Error(`Sofie Core at ${baseURL} did not respond within ${STARTUP_TIMEOUT_MS / 1000}s`, {
		cause: lastError,
	})
}

function isCoreRunning(): boolean {
	return compose(['ps', '--all', '--format', '{{.State}}', 'core'], { quiet: true }).trim() === 'running'
}
