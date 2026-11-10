import { describe, expect, beforeEach, vi } from 'vitest'
import { createDebounce } from '../debounce'
import { test } from '../../__mocks__/helpers/testLifetime'
import { createChildAbort } from '../observerLifetime'

describe('createDebounce', () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})

	test('invokes once the wait has elapsed, with the latest arguments', async ({ lifetime }) => {
		const abort = createChildAbort(lifetime)
		const fn = vi.fn()
		const debounced = createDebounce(fn, 10, abort.signal)

		debounced('a')
		debounced('b')
		expect(fn).toHaveBeenCalledTimes(0)

		await vi.advanceTimersByTimeAsync(20)
		expect(fn).toHaveBeenCalledTimes(1)
		expect(fn).toHaveBeenCalledWith('b')
	})

	test('aborting the signal discards a pending invocation', async ({ lifetime }) => {
		const abort = createChildAbort(lifetime)
		const fn = vi.fn()
		const debounced = createDebounce(fn, 10, abort.signal)

		debounced()
		abort.abort()

		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(0)
	})

	test('calling after the signal has aborted does nothing', async ({ lifetime }) => {
		const abort = createChildAbort(lifetime)
		abort.abort()

		const fn = vi.fn()
		const debounced = createDebounce(fn, 10, abort.signal)

		debounced()

		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(0)
	})
})
