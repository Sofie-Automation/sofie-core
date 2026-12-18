import { test, expect } from '../src/fixtures.js'

/**
 * Every top-level page should render without throwing.
 * This is deliberately shallow: it catches a build which is broken as a whole (failed imports, missing exports),
 * not the behaviour of the individual pages.
 */
const ROUTES: { path: string; heading: string | RegExp }[] = [
	{ path: '/', heading: 'Rundowns' },
	{ path: '/settings', heading: 'Studios' }, // The settings menu, the landing page itself is empty
	{ path: '/settings/tools/system', heading: 'General' },
	{ path: '/settings/tools/migration', heading: 'Upgrade Database' },
	{ path: '/settings/tools/snapshots', heading: 'Take a Snapshot' },
	{ path: '/status', heading: 'System Status' },
	{ path: '/testTools', heading: 'Timeline state' },
]

for (const { path, heading } of ROUTES) {
	test(`${path} renders`, async ({ page }) => {
		await page.goto(path)

		// The header is shared by all the pages
		await expect(page.locator('.logo-text')).toContainText('Sofie')
		await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible()
	})
}
