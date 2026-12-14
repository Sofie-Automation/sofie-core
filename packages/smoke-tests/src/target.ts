import { execFileSync } from 'node:child_process'
import path from 'node:path'

/**
 * Where the tests point.
 * By default, a docker compose stack of the image under test is started (see docker-compose.yml).
 * When SOFIE_SMOKE_URL is set, that instance is used instead and docker is not touched,
 * eg `yarn smoke:dev` runs against the vite dev server of `yarn dev`.
 */
const externalUrl = process.env.SOFIE_SMOKE_URL || undefined

export const usesDocker = !externalUrl

export const baseURL = externalUrl ?? `http://localhost:${process.env.SOFIE_SMOKE_PORT || '3300'}`

const composeFile = path.join(import.meta.dirname, '../docker-compose.yml')

/** Run a docker compose command against the smoke test stack */
export function compose(args: string[], options: { quiet?: boolean; timeoutMs?: number } = {}): string {
	return execFileSync('docker', ['compose', '-f', composeFile, ...args], {
		encoding: 'utf8',
		stdio: options.quiet ? 'pipe' : ['ignore', 'pipe', 'inherit'],
		maxBuffer: 64 * 1024 * 1024,
		// When set, the command is killed (and this throws) once it has run this long.
		// SIGKILL, as this waits for the command to exit, and it could ignore the default SIGTERM
		timeout: options.timeoutMs,
		killSignal: 'SIGKILL',
	})
}

/** The services of the stack, as named in docker-compose.yml */
export function getServices(): string[] {
	return compose(['config', '--services'], { quiet: true }).split('\n').filter(Boolean)
}

/** The log output of a container of the stack */
export function getServiceLogs(service: string): string {
	return compose(['logs', '--no-color', '--no-log-prefix', service], { quiet: true })
}

/** The log output of the Sofie Core container */
export function getCoreLogs(): string {
	return getServiceLogs('core')
}
