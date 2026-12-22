import { describe, expect } from 'vitest'
import { test } from '../testLifetime'

describe('test lifetime', () => {
	let previousLifetime: AbortSignal | undefined

	test('provides a lifetime which is live during the test', ({ lifetime }) => {
		expect(lifetime.aborted).toBe(false)
		previousLifetime = lifetime
	})

	test('the lifetime of the previous test has been aborted', () => {
		expect(previousLifetime?.aborted).toBe(true)
	})

	test('each test gets its own lifetime', async ({ lifetime }) => {
		expect(lifetime).not.toBe(previousLifetime)
		await Promise.resolve()
		expect(lifetime.aborted).toBe(false)
	})

	test.fails('a failing test', ({ lifetime }) => {
		previousLifetime = lifetime
		expect(lifetime.aborted).toBe(true) // Fails, as the test is still running
	})

	test('the lifetime of a failed test has been aborted', () => {
		expect(previousLifetime?.aborted).toBe(true)
	})
})
