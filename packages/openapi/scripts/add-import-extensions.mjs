/**
 * Adds the file extensions which native ESM requires to the relative imports of the generated typescript client.
 * The version of openapi-generator which we use has no option to generate them.
 */
import fs from 'node:fs/promises'
import path from 'node:path'

const CLIENT_DIR = path.join(import.meta.dirname, '../client/ts')

async function isDirectory(dirPath) {
	const stat = await fs.stat(dirPath).catch(() => null)
	return !!stat?.isDirectory()
}

const entries = await fs.readdir(CLIENT_DIR, { recursive: true })
for (const entry of entries.filter((name) => name.endsWith('.ts'))) {
	const filePath = path.join(CLIENT_DIR, entry)
	let content = await fs.readFile(filePath, 'utf8')

	const specifiers = new Set(Array.from(content.matchAll(/ from '(\.[^']*)'/g), (match) => match[1]))
	for (const specifier of specifiers) {
		if (specifier.endsWith('.js')) continue

		const suffix = (await isDirectory(path.resolve(path.dirname(filePath), specifier))) ? '/index.js' : '.js'
		content = content.replaceAll(` from '${specifier}'`, ` from '${specifier}${suffix}'`)
	}

	await fs.writeFile(filePath, content)
}
