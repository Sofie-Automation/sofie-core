import { describe, expect, vi } from 'vitest'
import { runTimersUntilNow } from '../__mocks__/helpers/timers'
import { TimeJumpDetector } from '../systemTime'
import { test } from '../__mocks__/helpers/testLifetime'
import { createChildAbort } from '../lib/observerLifetime'

describe('lib/systemTime', () => {
	test('TimeJumpDetector', async ({ lifetime }) => {
		vi.useFakeTimers()
		const mockCallback = vi.fn()
		let now = Date.now()
		let monotonicNow = BigInt(5000 * 1000000) // say it's running for 5 seconds
		const mockDateNow = vi.spyOn(global.Date, 'now').mockImplementation(() => now)
		const mockProcessHrtime = vi.spyOn(global.process.hrtime, 'bigint').mockImplementation(() => monotonicNow)

		const timeJumpDetector = new TimeJumpDetector(10000, mockCallback)
		const scope = createChildAbort(lifetime)
		timeJumpDetector.start(scope.signal)

		vi.advanceTimersByTime(11000)
		await runTimersUntilNow()
		expect(mockCallback).toHaveBeenCalledTimes(0)

		now += 11000
		monotonicNow += BigInt(11051 * 1000000)

		vi.advanceTimersByTime(11000)
		await runTimersUntilNow()
		expect(mockCallback).toHaveBeenCalledTimes(1)
		mockCallback.mockClear()

		now += 11000
		monotonicNow += BigInt(10951 * 1000000)

		vi.advanceTimersByTime(11000)
		await runTimersUntilNow()
		expect(mockCallback).toHaveBeenCalledTimes(0)

		scope.abort()
		mockDateNow.mockRestore()
		mockProcessHrtime.mockRestore()
	})
})
