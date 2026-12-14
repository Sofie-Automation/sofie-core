import fs from 'fs/promises'
import { exit } from 'process'
import { setTimeout as sleep } from 'timers/promises'

/** How many times to try the download. Maven Central often rate limits the CI runners with a 429 */
const MAX_DOWNLOAD_ATTEMPTS = 5
/** The longest to wait between attempts, even if the server asks for longer */
const MAX_RETRY_DELAY = 60_000

/** @returns The delay the server asked for in ms, if any */
function parseRetryAfter(value) {
	if (!value) return undefined
	const seconds = Number(value)
	if (!Number.isNaN(seconds)) return seconds * 1000
	const date = Date.parse(value)
	return Number.isNaN(date) ? undefined : date - Date.now()
}

async function download(url, path) {
	for (let attempt = 1; ; attempt++) {
		let failure
		let retryable = true
		let retryAfter
		try {
			const res = await fetch(url)
			if (res.ok) {
				await fs.writeFile(path, res.body)
				console.log(`Downloaded '${path}'`)
				return
			}

			failure = `Server responded with ${res.status} ${res.statusText}`
			// Rate limiting and server errors could be temporary, other http errors won't be
			retryable = res.status === 429 || res.status >= 500
			retryAfter = parseRetryAfter(res.headers.get('retry-after'))
		} catch (e) {
			// A network error, which could be temporary
			failure = `${e.message}${e.cause ? ` (${e.cause.message ?? e.cause})` : ''}`
			// Don't leave a partial download behind, as it would be used next time
			await fs.rm(path, { force: true })
		}

		console.log(`Error while downloading: ${failure}`)
		if (attempt >= MAX_DOWNLOAD_ATTEMPTS || !retryable) throw new Error(`Failed to download ${url}: ${failure}`)

		const delay = Math.min(Math.max(5000 * 2 ** (attempt - 1), retryAfter ?? 0), MAX_RETRY_DELAY)
		console.log(`Retrying in ${delay / 1000}s (attempt ${attempt + 1} of ${MAX_DOWNLOAD_ATTEMPTS})`)
		await sleep(delay)
	}
}

async function checkInstall() {
	console.log('Checking/Installing swagger codegen.')
	await fs.mkdir('jars').catch((e) => {
		if (e.code === 'EEXIST') return
		else throw e
	})

	// Google's mirror of Maven Central, as repo1.maven.org often rate limits the CI runners (same as openapitools.json)
	const srcPath =
		'https://maven-central.storage-download.googleapis.com/maven2/io/swagger/codegen/v3/swagger-codegen-cli/3.0.51/swagger-codegen-cli-3.0.51.jar'
	const swaggerFilename = 'swagger-codegen-cli.jar'
	await fs
		.access(`jars/${swaggerFilename}`, fs.constants.R_OK)
		.catch(async () => download(srcPath, `jars/${swaggerFilename}`))
}

await checkInstall()

exit(0)
