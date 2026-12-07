import { test, expect } from '@playwright/test'
import { getCoreLogs, usesDocker } from '../src/target.js'

test('the health endpoint reports the system as running', async ({ request }) => {
	const response = await request.get('/health')
	expect(response.status(), await response.text()).toBe(200)
	expect(await response.json()).toMatchObject({ status: expect.stringMatching(/^(OK|WARNING)$/) })
})

test('the server started without logging errors', () => {
	test.skip(!usesDocker, 'The server logs are only available when running against docker')

	// In production the server logs one JSON object per line
	const errors = getCoreLogs()
		.split('\n')
		.filter((line) => {
			if (!line.trim()) return false
			try {
				return JSON.parse(line).level === 'error'
			} catch {
				// Not from the logger, but node prints crashes and unhandled rejections as plain text
				return /error|exception/i.test(line)
			}
		})

	expect(errors).toEqual([])
})
