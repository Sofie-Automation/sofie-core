import { defineConfig, devices } from '@playwright/test'
import { baseURL } from './src/target.js'

const isCI = !!process.env.CI

export default defineConfig({
	testDir: './tests',
	globalSetup: './src/global-setup.ts',
	globalTeardown: './src/global-teardown.ts',

	// The tests share one Sofie instance, and some of them change global settings
	workers: 1,
	fullyParallel: false,

	forbidOnly: isCI,
	retries: isCI ? 1 : 0,
	reporter: isCI ? [['list'], ['html', { open: 'never' }]] : [['list']],

	use: {
		baseURL,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
	},

	projects: [
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'] },
		},
	],
})
