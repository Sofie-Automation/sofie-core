import { test as base, expect, type Page } from '@playwright/test'

/**
 * Console errors which are expected and harmless. Keep this short: each entry here is a hole in the net.
 */
const IGNORED_CONSOLE_ERRORS: RegExp[] = []

export interface PageErrors {
	/** Errors seen so far, from uncaught exceptions and `console.error` */
	readonly list: string[]
}

/** Record uncaught exceptions and console errors of a page */
export function watchPageErrors(page: Page): PageErrors {
	const list: string[] = []
	page.on('pageerror', (err) => list.push(`Uncaught: ${err.stack ?? err.message}`))
	page.on('console', (msg) => {
		if (msg.type() !== 'error') return
		const text = msg.text()
		if (IGNORED_CONSOLE_ERRORS.some((re) => re.test(text))) return
		list.push(`console.error: ${text}`)
	})
	return { list }
}

/**
 * The test function to use for all UI tests.
 * It fails the test when the page throws or logs an error, which is how a broken build tends to show up
 * (an import that fails to resolve, a component which is undefined at render time, etc).
 */
export const test = base.extend<{ pageErrors: PageErrors }>({
	pageErrors: [
		async ({ page }, use) => {
			const errors = watchPageErrors(page)
			await use(errors)
			expect(errors.list, 'Errors in the browser').toEqual([])
		},
		{ auto: true },
	],
})

export { expect }
