import { setTimeout } from 'node:timers/promises'
import { baseURL, compose } from './target.js'

export interface Gateway {
	/** The service in docker-compose.yml */
	service: string
	/** Settings for the device, for gateways which refuse to run without some */
	settings?: Record<string, unknown>
}

/** The gateways in docker-compose.yml */
export const GATEWAYS: Gateway[] = [
	{ service: 'playout-gateway' },
	{ service: 'mos-gateway', settings: { mosId: 'sofie.smoke.mos' } },
	{ service: 'live-status-gateway' },
]

/** How long the gateways get to connect and settle, after being configured */
export const GATEWAY_TIMEOUT_MS = 60_000

/** A peripheral device, as the REST API describes it */
export interface ApiDevice {
	id: string
	name: string
	status: string
	connected: boolean
}

/** Call the Sofie Core REST API, returning the result */
async function callApi<T>(method: string, path: string, body?: unknown): Promise<T> {
	const response = await fetch(new URL(`/api/v1.0${path}`, baseURL), {
		method,
		headers: body === undefined ? undefined : { 'content-type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body),
		signal: AbortSignal.timeout(10_000),
	})
	const text = await response.text()
	if (!response.ok) throw new Error(`${method} ${path} failed with ${response.status}: ${text}`)
	return JSON.parse(text).result as T
}

/**
 * The device of a gateway in Core, if it has registered.
 * docker-compose.yml sets DEVICE_ID to `smoke-<service>`, and each gateway appends its own suffix to that
 */
export async function getGatewayDevice(gateway: Gateway): Promise<ApiDevice | undefined> {
	const devices = await callApi<{ id: string }[]>('GET', '/devices')
	const device = devices.find((d) => d.id.startsWith(`smoke-${gateway.service}`))
	return device && callApi<ApiDevice>('GET', `/devices/${encodeURIComponent(device.id)}`)
}

/** Whether Core sees the gateway as connected and healthy */
export function isGatewayRunning(device: ApiDevice | undefined): boolean {
	return !!device?.connected && device.status === 'good'
}

/**
 * The gateways shut themselves down when they are not assigned to a studio, as on a fresh install.
 * This assigns each of them to the studio and restarts them, so that they run properly.
 */
export async function setupGateways(): Promise<void> {
	const [studio] = await callApi<{ id: string }[]>('GET', '/studios')
	if (!studio) throw new Error('Sofie Core has no studio to assign the gateways to')

	// There is no REST API for the settings of a device, so they are put into the studio directly.
	// Attaching a device to the studio then uses them, as they already exist for its configId
	const settingOverrides = GATEWAYS.filter((g) => g.settings).map((g) => ({
		op: 'set',
		path: configIdFor(g),
		value: { name: g.service, options: g.settings },
	}))
	if (settingOverrides.length) {
		const update = JSON.stringify({
			$push: { 'peripheralDeviceSettings.deviceSettings.overrides': { $each: settingOverrides } },
		})
		compose(
			[
				'exec',
				'-T',
				'mongo',
				'mongosh',
				'--quiet',
				'sofie',
				'--eval',
				`db.studios.updateOne({ _id: ${JSON.stringify(studio.id)} }, ${update})`,
			],
			{ quiet: true }
		)
	}

	// Each gateway registers its device when it first connects, before shutting down for having no studio
	for (const gateway of GATEWAYS) {
		const device = await waitFor(async () => getGatewayDevice(gateway), `${gateway.service} to register with Core`)
		await callApi('PUT', `/studios/${encodeURIComponent(studio.id)}/devices`, {
			deviceId: device.id,
			configId: configIdFor(gateway),
		})
	}

	compose(['restart', ...GATEWAYS.map((g) => g.service)], { quiet: true })

	// Let them settle, so that the other tests see the whole system running. Whether each one made it is checked
	// by tests/gateways.spec.ts, which gives a clearer failure than failing the setup
	await waitFor(async () => {
		const devices = await Promise.all(GATEWAYS.map(getGatewayDevice))
		return devices.every(isGatewayRunning) || undefined
	}, 'the gateways to run').catch(() => undefined)
}

function configIdFor(gateway: Gateway): string {
	return `smoke-${gateway.service}`
}

/** Poll until `fn` returns something, or throw once GATEWAY_TIMEOUT_MS has passed */
async function waitFor<T>(fn: () => Promise<T | undefined>, description: string): Promise<T> {
	const deadline = Date.now() + GATEWAY_TIMEOUT_MS
	while (Date.now() < deadline) {
		const result = await fn().catch(() => undefined)
		if (result !== undefined) return result
		await setTimeout(1000)
	}
	throw new Error(`Timed out waiting for ${description}`)
}
