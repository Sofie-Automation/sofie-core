import { beforeEach, afterEach, vi } from 'vitest'
import { setLogLevel } from '../logging'
import { resetRandomId } from './random'
import { LogLevel } from '@sofie-automation/meteor-lib/dist/lib'
import { SupressLogMessages } from './suppressLogging'
import './_extendExpect'

// This file is run before all tests start.

// 'Mock' the random string generator
// eslint-disable-next-line n/file-extension-in-import -- dynamic import() in a commonjs package needs the extension
vi.mock('nanoid', async () => (await import('./random.js')).setup())

// Mock the ntp client, so that determineDiffTime doesn't use the network. vitest doesn't apply the mocks for
// node_modules in src/api/__mocks__ automatically. The module object is copied, as systemTime assigns to it
// eslint-disable-next-line n/file-extension-in-import -- dynamic import() in a commonjs package needs the extension
vi.mock('ntp-client', async () => ({ default: { ...(await import('../api/__mocks__/ntp-client.js')) } }))

// eslint-disable-next-line n/file-extension-in-import -- dynamic import() in a commonjs package needs the extension
vi.mock('../api/integration/slack', async () => (await import('./slack.js')).setup())
// eslint-disable-next-line n/file-extension-in-import -- dynamic import() in a commonjs package needs the extension
vi.mock('../worker/worker', async () => (await import('./worker.js')).setup())

// The job worker's clock, as the job worker's own tests mock it, so that a test driving its jobs sets the time of each
// job. Until a test sets a time it reads the real clock
vi.mock('@sofie-automation/job-worker/dist/lib/time', async () =>
	// eslint-disable-next-line n/file-extension-in-import -- dynamic import() in a commonjs package needs the extension
	(await import('../../../job-worker/src/__mocks__/time.js')).setup()
)

SupressLogMessages.init()

beforeEach(() => {
	setLogLevel(LogLevel.WARN)
	// put setLogLevel('info') in the beginning of your test to see logs

	resetRandomId()
})
afterEach(() => {
	// Expect all log messages that have been explicitly supressed, to have been handled:
	SupressLogMessages.expectAllMessagesToHaveBeenHandled()
})
