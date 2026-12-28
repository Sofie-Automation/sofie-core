import { describe, test, expect, beforeEach, afterEach, vi, type Mock } from 'vitest'
import { StatusCode } from '@sofie-automation/server-core-integration'
import type { CoreConnectionChild } from '@sofie-automation/server-core-integration'
import type { DeviceOptionsAny } from 'timeline-state-resolver'
import type { BaseRemoteDeviceIntegration } from 'timeline-state-resolver/dist/service/remoteDeviceInstance'
import { CoreHandler, CoreTSRDeviceHandler } from '../coreHandler.js'

/** Let the queue (which uses setTimeout) and pending promises run */
const flush = async () => vi.runAllTimersAsync()

describe('CoreTSRDeviceHandler status reporting', () => {
	let calls: Array<{ statusCode: StatusCode; finish: () => void; fail: (e: Error) => void }>
	let deviceStatus: StatusCode | undefined
	let logger: { error: Mock }
	let deviceHandler: CoreTSRDeviceHandler

	beforeEach(() => {
		vi.spyOn(console, 'log').mockImplementation(() => undefined)
		calls = []
		deviceStatus = undefined
		logger = { error: vi.fn() }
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

		deviceHandler = new CoreTSRDeviceHandler(
			{ logger } as unknown as CoreHandler,
			Promise.resolve({} as BaseRemoteDeviceIntegration<DeviceOptionsAny>),
			'test-device'
		)
		deviceHandler.core = deviceCore as unknown as CoreConnectionChild
	})

	afterEach(() => {
		vi.restoreAllMocks()
		vi.useRealTimers()
	})

	test('a slow older status does not overwrite a newer one', async () => {
		deviceHandler.statusChanged({ statusCode: StatusCode.BAD, messages: ['bad'], active: true })
		deviceHandler.statusChanged({ statusCode: StatusCode.GOOD, messages: [], active: true })
		await flush()

		// Only one call at a time: GOOD waits for BAD
		expect(calls.map((c) => c.statusCode)).toEqual([StatusCode.BAD])

		calls[0].finish()
		await flush()

		calls[1].finish()
		await flush()

		expect(calls.map((c) => c.statusCode)).toEqual([StatusCode.BAD, StatusCode.GOOD])
		expect(deviceStatus).toBe(StatusCode.GOOD)
	})

	test('a failed send is logged and does not block the next one', async () => {
		deviceHandler.statusChanged({ statusCode: StatusCode.BAD, messages: [], active: true })
		deviceHandler.statusChanged({ statusCode: StatusCode.GOOD, messages: [], active: true })
		await flush()

		calls[0].fail(new Error('Core unavailable'))
		await flush()
		expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('Core unavailable'))

		calls[1].finish()
		await flush()
		expect(deviceStatus).toBe(StatusCode.GOOD)
	})

	test('status updates are serialized so the newest status wins.', async () => {
		deviceHandler.statusChanged({ statusCode: StatusCode.BAD, messages: [], active: true }) // BAD
		deviceHandler.statusChanged({ statusCode: StatusCode.GOOD, messages: [], active: true }) // GOOD
		deviceHandler.statusChanged({ statusCode: StatusCode.BAD, messages: [], active: true }) // BAD
		deviceHandler.statusChanged({ statusCode: StatusCode.FATAL, messages: [], active: true }) // FATAL
		deviceHandler.statusChanged({ statusCode: StatusCode.GOOD, messages: [], active: true }) // GOOD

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
		deviceHandler.statusChanged({ statusCode: StatusCode.GOOD, messages: [], active: true })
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
