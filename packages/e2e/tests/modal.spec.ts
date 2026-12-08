import { test, expect } from '../src/fixtures.js'

test('a modal dialog opens and closes', async ({ page }) => {
	await page.goto('/settings/tools/migration')

	await page.getByRole('button', { name: 'Reset All Versions' }).click()

	const dialog = page.getByRole('dialog')
	await expect(dialog).toBeVisible()
	await expect(dialog).toContainText('Are you sure you want to reset the database version?')

	// Dismiss it without resetting anything
	await page.keyboard.press('Escape')
	await expect(dialog).toBeHidden()
})
