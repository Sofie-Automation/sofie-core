import { test, expect } from '@playwright/test'
import { GATEWAYS, GATEWAY_TIMEOUT_MS, getGatewayDevice, isGatewayRunning } from '../src/gateways.js'
import { compose, usesDocker } from '../src/target.js'

test.describe('gateways', () => {
	test.skip(!usesDocker, 'The gateways are only started when running against docker')

	for (const gateway of GATEWAYS) {
		test(`${gateway.service} runs, connected to Sofie Core`, async () => {
			test.setTimeout(GATEWAY_TIMEOUT_MS + 30_000)

			// The global setup has assigned it to the studio and restarted it, so it should be up already
			await expect
				.poll(async () => isGatewayRunning(await getGatewayDevice(gateway).catch(() => undefined)), {
					message: `Core should see ${gateway.service} as connected and good`,
					timeout: GATEWAY_TIMEOUT_MS,
				})
				.toBe(true)

			// And the gateway agrees, if it is still running
			expect(getReadiness(gateway.service)).toBe('READY')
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
