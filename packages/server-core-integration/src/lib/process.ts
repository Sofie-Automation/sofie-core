import * as fs from 'fs'
import type { DDPTLSOptions } from './ddpClient.js'
import type { SomeLogger } from './types.js'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError.js'

export interface CertificatesConfig {
	/** Will cause the Node application to blindly accept all certificates. Not recommended unless in local, controlled networks. */
	unsafeSSL: boolean
	/** Paths to certificates to load, for SSL-connections */
	certificates: string[]
}

/** The subset of TLSOpts that can be derived from a CertificatesConfig */

export function loadDDPTLSOptions(logger: SomeLogger, certConfig: CertificatesConfig): DDPTLSOptions {
	const result: DDPTLSOptions = {}

	if (certConfig.unsafeSSL) {
		logger.info(
			'Disabling certificate validation (rejectUnauthorized: false), be sure to ONLY DO THIS ON A LOCAL NETWORK!'
		)
		result.rejectUnauthorized = false
	}

	if (certConfig.certificates.length) {
		logger.info(`Loading certificates...`)
		const certificates: Buffer[] = []
		for (const certificate of certConfig.certificates) {
			try {
				certificates.push(fs.readFileSync(certificate))
				logger.info(`Using certificate "${certificate}"`)
			} catch (error) {
				logger.error(`Error loading certificate "${certificate}"`, error)
			}
		}
		result.ca = certificates
	}

	return result
}

/**
 * Handle SIGTERM/SIGINT by running the provided shutdown, then exiting.
 * Without this, node ignores SIGTERM when running as PID 1 (eg in a container), so the process gets killed only once the grace period runs out.
 * A second signal, or the shutdown taking longer than timeoutMs, exits immediately.
 */
export function registerShutdownHandler(
	logger: SomeLogger,
	shutdown: () => Promise<void>,
	timeoutMs = 10_000
): void {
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
			logger.error(`Shutdown did not complete within ${timeoutMs}ms, exiting`)
			// eslint-disable-next-line n/no-process-exit
			process.exit(1)
		}, timeoutMs).unref()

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
