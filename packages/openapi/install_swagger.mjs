import fs from 'fs/promises'
import { exit } from 'process'
import { setTimeout as sleep } from 'timers/promises'
// eslint-disable-next-line n/no-unpublished-import
import wget from 'wget-improved'

async function get(url, path) {
	let totalBytes = 0
	let lastProgress = 0
	return new Promise((resolve, reject) => {
		const download = wget.download(url, path)
		download.on('error', function (err) {
			console.log('Error while downloading:', err)
			reject(err)
		})
		download.on('start', function (fileSize) {
			totalBytes = fileSize
		})
		download.on('progress', function (progress) {
			const curProgress = (progress * 100).toFixed(0)
			if (curProgress - lastProgress >= 10) {
				process.stdout.write(`Downloaded ${curProgress}% of '${path}'.\r`)
				lastProgress = curProgress
			}
		})
		download.on('end', function (output) {
			process.stdout.write(`${output}, total length ${totalBytes} bytes.\n`)
			resolve(output)
		})
	})
}

/** How many times to try the download. Maven Central often rate limits the CI runners with a 429 */
const MAX_DOWNLOAD_ATTEMPTS = 5

async function getWithRetry(url, path) {
	for (let attempt = 1; ; attempt++) {
		try {
			return await get(url, path)
		} catch (e) {
			// Don't leave a partial download behind, as it would be used next time
			await fs.rm(path, { force: true })
			if (attempt >= MAX_DOWNLOAD_ATTEMPTS) throw e

			const delay = 5000 * 2 ** (attempt - 1)
			console.log(`Retrying in ${delay / 1000}s (attempt ${attempt + 1} of ${MAX_DOWNLOAD_ATTEMPTS})`)
			await sleep(delay)
		}
	}
}

async function checkInstall() {
	console.log('Checking/Installing swagger codegen.')
	await fs.mkdir('jars').catch((e) => {
		if (e.code === 'EEXIST') return
		else throw e
	})

	const srcPath =
		'https://repo1.maven.org/maven2/io/swagger/codegen/v3/swagger-codegen-cli/3.0.51/swagger-codegen-cli-3.0.51.jar'
	const swaggerFilename = 'swagger-codegen-cli.jar'
	await fs
		.access(`jars/${swaggerFilename}`, fs.constants.R_OK)
		.catch(async () => getWithRetry(srcPath, `jars/${swaggerFilename}`))
}

await checkInstall()

exit(0)
