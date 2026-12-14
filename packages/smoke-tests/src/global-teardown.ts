import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { compose, getCoreLogs, usesDocker } from './target.js'

export default function globalTeardown(): void {
	if (!usesDocker) return

	try {
		// Keep the server logs, CI uploads them alongside the Playwright report
		const resultsDir = path.join(import.meta.dirname, '../test-results')
		mkdirSync(resultsDir, { recursive: true })
		writeFileSync(path.join(resultsDir, 'sofie-core.log'), getCoreLogs())
	} finally {
		if (process.env.SOFIE_SMOKE_KEEP) {
			console.log('SOFIE_SMOKE_KEEP is set, leaving the docker compose stack running')
		} else {
			compose(['down', '--volumes'], { quiet: true })
		}
	}
}
