import { test, expect } from '@playwright/test'
import { GATEWAYS, GATEWAY_TIMEOUT_MS, getGatewayDevice, isGatewayRunning } from '../src/gateways.js'
import { compose, usesDocker } from '../src/target.js'

test.describe('gateways', () => {
	test.skip(!usesDocker, 'The gateways are only started when running against docker')

	for (const gateway of GATEWAYS) {
		test(`${gateway.service} runs, connected to Sofie Core`, async () => {
			test.setTimeout(2 * GATEWAY_TIMEOUT_MS + 30_000)

			// The global setup has assigned it to the studio and restarted it, so it should be up already
			await expect
				.poll(async () => isGatewayRunning(await getGatewayDevice(gateway).catch(() => undefined)), {
					message: `Core should see ${gateway.service} as connected and good`,
					timeout: GATEWAY_TIMEOUT_MS,
				})
				.toBe(true)

			// And the gateway agrees. It can report to Core before it has finished starting up, so this can lag behind.
			// /readyz is the connection to Core, /healthz is the gateway having finished initializing without errors
			await expect
				.poll(
					() => ({
						readyz: getProbe(gateway.service, 'readyz'),
						healthz: getProbe(gateway.service, 'healthz'),
					}),
					{
						message: `${gateway.service} should report itself as ready and healthy`,
						timeout: GATEWAY_TIMEOUT_MS,
					}
				)
				.toEqual({ readyz: 'READY', healthz: 'OK' })
		})
	}
})

/** What a health endpoint of a gateway answers, or why it could not be reached */
function getProbe(service: string, probe: 'readyz' | 'healthz'): string {
	try {
		// busybox wget is in the alpine base image, and exits non-zero on a 503.
		// Bounded, as a stuck `docker compose exec` would block the whole test run
		return compose(['exec', '-T', service, 'wget', '-qO-', `http://127.0.0.1:3010/${probe}`], {
			quiet: true,
			timeoutMs: 10_000,
		}).trim()
	} catch (e) {
		return (e as { stderr?: string }).stderr?.trim() || String(e)
	}
}
