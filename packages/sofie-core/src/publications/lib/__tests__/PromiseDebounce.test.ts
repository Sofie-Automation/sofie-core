import { describe, expect, beforeEach, vi } from 'vitest'
import { sleep } from '@sofie-automation/shared-lib/dist/lib/lib'
import { PromiseDebounce } from '../PromiseDebounce'
import { test } from '../../../__mocks__/helpers/testLifetime'
import { createChildAbort } from '../../../lib/observerLifetime'

describe('PromiseDebounce', () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})

	test('trigger', async ({ lifetime }) => {
		const fn = vi.fn()
		const debounce = new PromiseDebounce(fn, 10, lifetime)

		// No promise returned
		expect(debounce.trigger()).toBe(undefined)
		// Not called yet
		expect(fn).toHaveBeenCalledTimes(0)

		// Wait for a bit
		await vi.advanceTimersByTimeAsync(6)
		expect(fn).toHaveBeenCalledTimes(0)

		// Wait a bit more
		await vi.advanceTimersByTimeAsync(6)
		expect(fn).toHaveBeenCalledTimes(1)

		// No more calls
		fn.mockClear()
		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(0)
	})

	test('call', async ({ lifetime }) => {
		const fn = vi.fn()
		const debounce = new PromiseDebounce(fn, 10, lifetime)

		const ps = debounce.call()
		expect(ps).not.toBe(undefined)
		// Not called yet
		expect(fn).toHaveBeenCalledTimes(0)

		// Wait for a bit
		await vi.advanceTimersByTimeAsync(6)
		expect(fn).toHaveBeenCalledTimes(0)

		// Wait a bit more
		await vi.advanceTimersByTimeAsync(6)
		expect(fn).toHaveBeenCalledTimes(1)

		// Should resolve without any more timer ticking
		await expect(ps).resolves.toBe(undefined)

		// No more calls
		fn.mockClear()
		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(0)
	})

	test('call after the signal has aborted rejects immediately', async ({ lifetime }) => {
		const fn = vi.fn()
		const abort = createChildAbort(lifetime)
		const debounce = new PromiseDebounce(fn, 10, abort.signal)

		const reason = new Error('Lifetime ended')
		abort.abort(reason)

		await expect(debounce.call()).rejects.toBe(reason)
		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(0)
	})

	test('cancelWaiting - trigger', async ({ lifetime }) => {
		const fn = vi.fn()
		const debounce = new PromiseDebounce(fn, 10, lifetime)

		// No promise returned
		expect(debounce.trigger()).toBe(undefined)
		// Not called yet
		expect(fn).toHaveBeenCalledTimes(0)

		// Wait for a bit
		await vi.advanceTimersByTimeAsync(6)
		expect(fn).toHaveBeenCalledTimes(0)

		// Cancel waiting
		debounce.cancelWaiting()

		// Wait until the timer should have fired
		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(0)
	})

	test('cancelWaiting - call', async ({ lifetime }) => {
		const fn = vi.fn()
		const debounce = new PromiseDebounce(fn, 10, lifetime)

		const ps = debounce.call()
		ps.catch(() => null) // Add an error handler
		expect(ps).not.toBe(undefined)
		// Not called yet
		expect(fn).toHaveBeenCalledTimes(0)

		// Wait for a bit
		await vi.advanceTimersByTimeAsync(6)
		expect(fn).toHaveBeenCalledTimes(0)

		// Cancel waiting
		debounce.cancelWaiting()

		// Wait until the timer should have fired
		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(0)

		// Should have rejected
		await expect(ps).rejects.toThrow('Cancelled')
	})

	test('cancelWaiting - call with error', async ({ lifetime }) => {
		const fn = vi.fn()
		const debounce = new PromiseDebounce(fn, 10, lifetime)

		const ps = debounce.call()
		ps.catch(() => null) // Add an error handler
		expect(ps).not.toBe(undefined)
		// Not called yet
		expect(fn).toHaveBeenCalledTimes(0)

		// Wait for a bit
		await vi.advanceTimersByTimeAsync(6)
		expect(fn).toHaveBeenCalledTimes(0)

		// Cancel waiting
		debounce.cancelWaiting(new Error('Custom error'))

		// Wait until the timer should have fired
		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(0)

		// Should have rejected
		await expect(ps).rejects.toThrow('Custom error')
	})

	test('trigger - multiple', async ({ lifetime }) => {
		const fn = vi.fn()
		const debounce = new PromiseDebounce<void, [number]>(fn, 10, lifetime)

		// No promise returned
		expect(debounce.trigger(1)).toBe(undefined)
		// Not called yet
		expect(fn).toHaveBeenCalledTimes(0)

		// Wait for a bit
		await vi.advanceTimersByTimeAsync(6)
		expect(fn).toHaveBeenCalledTimes(0)

		// Trigger again
		expect(debounce.trigger(3)).toBe(undefined)
		expect(debounce.trigger(5)).toBe(undefined)

		// Wait until the timer should have fired
		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(1)
		expect(fn).toHaveBeenCalledWith(5)
	})

	test('trigger - during slow execution', async ({ lifetime }) => {
		const fn = vi.fn(async () => sleep(100))
		const debounce = new PromiseDebounce<void, [number]>(fn, 10, lifetime)

		// No promise returned
		expect(debounce.trigger(1)).toBe(undefined)
		// Not called yet
		expect(fn).toHaveBeenCalledTimes(0)

		// Wait for it to start executing
		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(1)
		expect(fn).toHaveBeenCalledWith(1)

		// Trigger again
		fn.mockClear()
		expect(debounce.trigger(3)).toBe(undefined)
		await vi.advanceTimersByTimeAsync(20)
		expect(debounce.trigger(5)).toBe(undefined)

		// Wait until the second timer timer should
		await vi.advanceTimersByTimeAsync(100)
		expect(fn).toHaveBeenCalledTimes(1)
		expect(fn).toHaveBeenCalledWith(5)
	})

	test('call - return value', async ({ lifetime }) => {
		const fn = vi.fn(async (val) => {
			await sleep(100)
			return val
		})
		const debounce = new PromiseDebounce<number, [number]>(fn, 10, lifetime)

		const ps1 = debounce.call(1)
		expect(ps1).not.toBe(undefined)
		// Not called yet
		expect(fn).toHaveBeenCalledTimes(0)

		// Wait for it to start executing
		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(1)
		expect(fn).toHaveBeenCalledWith(1)

		// Trigger again
		fn.mockClear()
		const ps3 = debounce.call(3)
		await vi.advanceTimersByTimeAsync(20)
		const ps5 = debounce.call(5)

		// Wait until the second timer timer should
		await vi.advanceTimersByTimeAsync(150)
		expect(fn).toHaveBeenCalledTimes(1)
		expect(fn).toHaveBeenCalledWith(5)

		await expect(ps1).resolves.toBe(1)
		await expect(ps3).resolves.toBe(5)
		await expect(ps5).resolves.toBe(5)
	})

	test('call - throw error', async ({ lifetime }) => {
		const fn = vi.fn(async (val) => {
			await sleep(100)
			throw new Error(`Bad value: ${val}`)
		})
		const debounce = new PromiseDebounce<number, [number]>(fn, 10, lifetime)

		const ps1 = debounce.call(1)
		ps1.catch(() => null) // Add an error handler
		expect(ps1).not.toBe(undefined)
		// Not called yet
		expect(fn).toHaveBeenCalledTimes(0)

		// Wait for it to start executing
		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(1)
		expect(fn).toHaveBeenCalledWith(1)

		// Trigger again
		fn.mockClear()
		const ps3 = debounce.call(3)
		ps3.catch(() => null) // Add an error handler
		await vi.advanceTimersByTimeAsync(20)
		const ps5 = debounce.call(5)
		ps5.catch(() => null) // Add an error handler

		// Wait until the second timer timer should
		await vi.advanceTimersByTimeAsync(150)
		expect(fn).toHaveBeenCalledTimes(1)
		expect(fn).toHaveBeenCalledWith(5)

		await expect(ps1).rejects.toThrow('Bad value: 1')
		await expect(ps3).rejects.toThrow('Bad value: 5')
		await expect(ps5).rejects.toThrow('Bad value: 5')
	})

	test('canelWaiting - during slow execution', async ({ lifetime }) => {
		const fn = vi.fn(async () => sleep(100))
		const debounce = new PromiseDebounce<void, [number]>(fn, 10, lifetime)

		// No promise returned
		expect(debounce.trigger(1)).toBe(undefined)
		// Not called yet
		expect(fn).toHaveBeenCalledTimes(0)

		// Wait for it to start executing
		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(1)
		expect(fn).toHaveBeenCalledWith(1)

		// Trigger again
		fn.mockClear()
		expect(debounce.trigger(3)).toBe(undefined)
		await vi.advanceTimersByTimeAsync(20)
		expect(debounce.trigger(5)).toBe(undefined)

		debounce.cancelWaiting()

		// Wait until the second timer timer should
		await vi.advanceTimersByTimeAsync(100)
		expect(fn).toHaveBeenCalledTimes(0)
	})

	test('aborting the signal rejects waiters with the abort reason', async ({ lifetime }) => {
		const fn = vi.fn()
		const abort = createChildAbort(lifetime)
		const debounce = new PromiseDebounce(fn, 10, abort.signal)

		const ps = debounce.call()
		ps.catch(() => null) // Add an error handler

		abort.abort(new Error('Studio went away'))

		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(0)
		await expect(ps).rejects.toThrow('Studio went away')
	})

	test('aborting the signal discards a waiting execution', async ({ lifetime }) => {
		const fn = vi.fn()
		const abort = createChildAbort(lifetime)
		const debounce = new PromiseDebounce(fn, 10, abort.signal)

		debounce.trigger()
		abort.abort()

		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(0)
	})

	test('triggering after the signal aborts does nothing', async ({ lifetime }) => {
		const fn = vi.fn()
		const abort = createChildAbort(lifetime)
		const debounce = new PromiseDebounce(fn, 10, abort.signal)

		abort.abort()
		debounce.trigger()

		await vi.advanceTimersByTimeAsync(50)
		expect(fn).toHaveBeenCalledTimes(0)
	})
})
