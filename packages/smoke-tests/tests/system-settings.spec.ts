import { test, expect, watchPageErrors } from '../src/fixtures.js'

/**
 * A full round trip through the stack: a setting edited in one browser is saved by the server,
 * pushed out live to every other connected browser, and still there after a reload.
 */
test('the installation name is saved and shown live in other browsers', async ({ page, browser }) => {
	const newName = `smoke ${Date.now()}`

	// A second, independent browser, which only watches
	const otherContext = await browser.newContext()
	const otherPage = await otherContext.newPage()
	const otherPageErrors = watchPageErrors(otherPage)
	await otherPage.goto('/')
	await expect(otherPage.locator('.logo-text')).toBeVisible()

	await page.goto('/settings/tools/system')
	const nameInput = page.getByLabel('Installation name')
	const previousName = await nameInput.inputValue()

	try {
		await nameInput.fill(newName)
		await nameInput.press('Enter')

		// The other browser gets the change pushed to it, without reloading
		await expect(otherPage.locator('.logo-text')).toContainText(newName)
		await expect(otherPage).toHaveTitle(new RegExp(newName))

		// And it was saved
		await page.reload()
		await expect(page.getByLabel('Installation name')).toHaveValue(newName)
		await expect(page.locator('.logo-text')).toContainText(newName)
	} finally {
		// Put it back, for when running against a database which is not thrown away afterwards
		await page.getByLabel('Installation name').fill(previousName)
		await page.getByLabel('Installation name').press('Enter')
		await expect(otherPage.locator('.logo-text')).not.toContainText(newName)

		await otherContext.close()
	}

	expect(otherPageErrors.list, 'Errors in the other browser').toEqual([])
})
