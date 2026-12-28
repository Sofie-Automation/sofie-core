import { describe, test, expect, beforeEach, afterEach, vi, type Mock } from 'vitest'
import { StatusCode, type CoreConnectionChild } from '@sofie-automation/server-core-integration'
import type { IMOSConnectionStatus, IMOSDevice } from '@mos-connection/connector'
import type { CoreHandler } from '../coreHandler.js'
import { CoreMosDeviceHandler } from '../CoreMosDeviceHandler.js'
import type { MosHandler } from '../mosHandler.js'

/** Let the queue (which uses setTimeout) and pending promises run. */
const flush = async () => vi.runAllTimersAsync()

const disconnected: IMOSConnectionStatus = {
	PrimaryConnected: false,
	PrimaryStatus: 'Primary disconnected',
	SecondaryConnected: false,
	SecondaryStatus: '',
}
const connected: IMOSConnectionStatus = {
	PrimaryConnected: true,
	PrimaryStatus: '',
	SecondaryConnected: false,
	SecondaryStatus: '',
}

describe('CoreMosDeviceHandler status reporting', () => {
	let calls: Array<{ statusCode: StatusCode; finish: () => void, fail: (e: Error) => void }>
	let deviceStatus: StatusCode | undefined
	let deviceHandler: CoreMosDeviceHandler
	let logger: { error: Mock; info: Mock; warn: Mock }

	beforeEach(() => {
		calls = []
		deviceStatus = undefined
		logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() }
		vi.useFakeTimers()

		const deviceCore = {
			connected: true,
			setStatus: vi.fn(
				async (status: { statusCode: StatusCode }) =>
					new Promise((resolve, reject) => {
						calls.push({
							statusCode: status.statusCode,
							finish: () => {
								deviceStatus = status.statusCode
								resolve(status)
							},
							fail: reject,
						})
					})
			),
			destroy: vi.fn(),
		}

		deviceHandler = new CoreMosDeviceHandler(
			{ logger } as unknown as CoreHandler,
			{ idPrimary: 'test-mos-device' } as IMOSDevice,
			{ strict: false } as MosHandler,
			{}
		)
		deviceHandler.core = deviceCore as unknown as CoreConnectionChild
	})

	afterEach(() => {
		vi.restoreAllMocks()
		vi.useRealTimers()
	})

	test('a slow older status does not overwrite a newer one', async () => {
		deviceHandler.onMosConnectionChanged(disconnected)
		deviceHandler.onMosConnectionChanged(connected)
		await flush()

		// Only one call at a time: GOOD waits for BAD
		expect(calls.map((c) => c.statusCode)).toEqual([StatusCode.BAD])

		calls[0].finish()
		await flush()
		expect(calls.map((c) => c.statusCode)).toEqual([StatusCode.BAD, StatusCode.GOOD])

		calls[1].finish()
		await flush()
		expect(deviceStatus).toBe(StatusCode.GOOD)
	})

	test('a failed send is logged and does not block the next one', async () => {
		deviceHandler.onMosConnectionChanged(disconnected)
		deviceHandler.onMosConnectionChanged(connected)
		await flush()

		// Simulate a failure for the first call
		calls[0].fail(new Error('Core unavailable'))
		await flush()
		expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('Core unavailable'))


		// The second call should still succeed
		calls[1].finish()
		await flush()
		expect(deviceStatus).toBe(StatusCode.GOOD)
	})

	test('status updates are serialized so the newest status wins.', async () => {
		deviceHandler.onMosConnectionChanged(disconnected) // BAD
		deviceHandler.onMosConnectionChanged(connected) // GOOD
		deviceHandler.onMosConnectionChanged(disconnected) // BAD
		deviceHandler.onMosConnectionChanged(disconnected) // BAD
		deviceHandler.onMosConnectionChanged(connected) // GOOD



		// Repeatedly finish every call that is in flight, NEWEST FIRST.
		// Without a queue both calls are in flight, so GOOD finishes first and BAD overwrites it.
		// With a queue only one call is ever in flight, so the order cannot be broken.
		await flush()
		let handled = 0
		while (handled < calls.length) {
			const inFlight = calls.slice(handled)
			handled = calls.length
			inFlight.reverse().forEach((c) => c.finish())
			await flush() // lets the queue start the next call, if any
		}

		expect(deviceStatus).toBe(StatusCode.GOOD)
	})

	test('dispose waits for the in-flight status, so "Uninitialized" is what Core ends up with', async () => {
		deviceHandler.onMosConnectionChanged(connected)
		await flush()

		const disposed = deviceHandler.dispose()
		await flush()
		expect(calls).toHaveLength(1) // dispose has not raced the GOOD write

		calls[0].finish()
		await flush()
		calls[1].finish()
		await disposed

		expect(deviceStatus).toBe(StatusCode.BAD)
	})
})
