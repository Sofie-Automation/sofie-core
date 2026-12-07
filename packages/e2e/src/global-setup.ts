import { baseURL, compose, getCoreLogs, usesDocker } from './target.js'

const STARTUP_TIMEOUT_MS = 120_000

export default async function globalSetup(): Promise<void> {
	if (usesDocker) {
		// Clear out anything left behind by an aborted run, so that every run starts on an empty database
		compose(['down', '--volumes', '--remove-orphans'], { quiet: true })
		compose(['up', '--detach', '--wait', '--quiet-pull'])
	}

	try {
		await waitForServer()
	} catch (e) {
		if (usesDocker) console.error(`Sofie Core logs:\n${getCoreLogs()}`)
		throw e
	}
}

/** Wait until Sofie Core answers its health endpoint. Any response will do, the status is checked by a test */
async function waitForServer(): Promise<void> {
	const deadline = Date.now() + STARTUP_TIMEOUT_MS
	let lastError: unknown
	while (Date.now() < deadline) {
		if (usesDocker && !isCoreRunning()) throw new Error('The Sofie Core container exited during startup')

		try {
			await fetch(new URL('/health', baseURL))
			return
		} catch (e) {
			lastError = e
		}
		await new Promise((resolve) => setTimeout(resolve, 1000))
	}
	throw new Error(`Sofie Core at ${baseURL} did not respond within ${STARTUP_TIMEOUT_MS / 1000}s`, {
		cause: lastError,
	})
}

function isCoreRunning(): boolean {
	return compose(['ps', '--all', '--format', '{{.State}}', 'core'], { quiet: true }).trim() === 'running'
}
