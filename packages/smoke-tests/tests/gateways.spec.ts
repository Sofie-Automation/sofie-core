import { test, expect } from '@playwright/test'
import { compose, usesDocker } from '../src/target.js'

/** The gateway services in docker-compose.yml */
const GATEWAYS = ['playout-gateway', 'mos-gateway', 'live-status-gateway']

test.describe('gateways', () => {
	test.skip(!usesDocker, 'The gateways are only started when running against docker')

	for (const gateway of GATEWAYS) {
		test(`${gateway} connects to Sofie Core`, async () => {
			// The gateways start alongside Core, so they can take a while to get connected
			await expect.poll(() => getReadiness(gateway), { timeout: 60_000, intervals: [1000] }).toBe('READY')
		})
	}
})

/** What the /readyz endpoint of a gateway answers, or why it could not be reached */
function getReadiness(service: string): string {
	try {
		// busybox wget is in the alpine base image, and exits non-zero on a 503 (not connected to Core)
		return compose(['exec', '-T', service, 'wget', '-qO-', 'http://127.0.0.1:3010/readyz'], { quiet: true }).trim()
	} catch (e) {
		return (e as { stderr?: string }).stderr?.trim() || String(e)
	}
}
