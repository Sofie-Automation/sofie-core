import { describe, it, expect } from 'vitest'
import { PACKAGE_NAME } from '#client-sdk/index.js'

describe('index', () => {
	it('exports the package name', () => {
		expect(PACKAGE_NAME).toBe('@sofie-automation/client-sdk')
	})
})
