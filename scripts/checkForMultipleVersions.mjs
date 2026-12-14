import { exec } from 'node:child_process'
import { promisify } from 'node:util'

function hr() {
	// write regular dashes if this is a "simple" output stream ()
	if (!process.stdout.hasColors || !process.stdout.hasColors()) return '-'.repeat(process.stdout.columns ?? 40)
	return '─'.repeat(process.stdout.columns ?? 40)
}

/**
 * These are the libs we want to consider.
 * Its an array of arrays, to allow for multiple names to be treated as one package
 */
const libsToConsider = [
	['superfly-timeline'],
	['@mos-connection/connector', '@mos-connection/helper', '@mos-connection/model'],
	['timeline-state-resolver', 'timeline-state-resolver-types'],
]

/**
 * Get the installed versions of each of the packages, across all workspaces and their transitive dependencies.
 * yarn prints one locator per line, such as `"@mos-connection/helper@npm:5.0.1"`
 */
async function getInstalledVersions(names) {
	// Run through a shell, as on Windows yarn is a `yarn.cmd`. The names are the fixed list above, so need no escaping
	const { stdout } = await promisify(exec)(`yarn info --all --recursive --json --name-only ${names.join(' ')}`)

	const versions = new Map()
	for (const line of stdout.split('\n')) {
		if (!line.trim()) continue

		const locator = JSON.parse(line)
		// The name can be scoped, so the separator is the first `@` after the start
		const separator = locator.indexOf('@', 1)
		const name = locator.slice(0, separator)
		const reference = locator.slice(separator + 1)

		// A patched package references the npm version it patches, as `patch:name@npm%3A1.2.3#...`
		const version = /npm:([^#]+)/.exec(decodeURIComponent(reference))?.[1] ?? reference

		let entry = versions.get(name)
		if (!entry) {
			entry = new Set()
			versions.set(name, entry)
		}
		entry.add(version)
	}
	return versions
}

const allDepVersions = await getInstalledVersions(libsToConsider.flat())

let hasFailure = false

console.log(hr())
console.log(' 🔢 Checking dependency version consistency...')
console.log(hr())

// check each library
for (const libName of libsToConsider) {
	const allVersions = new Set()
	const nameStr = libName.join('/')
	for (const name of libName) {
		// get the versions of each library 'alias', and add them to the combined list
		const more = allDepVersions.get(name)
		if (more) {
			more.forEach((v) => allVersions.add(v))
		}
	}

	// output some info
	const str = Array.from(allVersions).join(', ')
	if (allVersions.size === 0) {
		console.log(`❔ No versions of "${nameStr}" installed`)
	} else if (allVersions.size === 1) {
		console.log(`✅ Single version of "${nameStr}" installed: ${str}`)
	} else {
		console.error(`⚠️ Multiple versions of "${nameStr}" installed: ${str}`)
		hasFailure = true
	}
}

process.exit(hasFailure ? 1 : 0)
