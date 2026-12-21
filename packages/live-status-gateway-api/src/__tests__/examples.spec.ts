import { describe, test, expect } from 'vitest'
import { execFileSync } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import YAML from 'yaml'
import { Ajv } from 'ajv'

/**
 * Checks every example in the API against the schema it illustrates, so that an example cannot go stale
 * when a schema changes. The API is merged from the current source files first, by the same script as
 * the build, so that every `$ref` is resolved and the check does not depend on the build having run.
 */

const PACKAGE_DIR = fileURLToPath(new URL('../..', import.meta.url))

function mergeApi(): unknown {
	const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'live-status-gateway-api-'))
	try {
		const outputFile = path.join(outputDir, 'asyncapi.yaml')
		execFileSync(process.execPath, ['scripts/merge-schemas.mjs', outputFile], { cwd: PACKAGE_DIR, stdio: 'pipe' })
		return YAML.parse(fs.readFileSync(outputFile, 'utf-8'))
	} finally {
		fs.rmSync(outputDir, { recursive: true, force: true })
	}
}

interface ExampleCase {
	/** Where the example is in the merged API */
	location: string
	schema: object
	example: unknown
}

/** A message holds its examples as `{ payload }` objects, for its `payload` schema */
function isMessage(node: Record<string, unknown>): boolean {
	return 'payload' in node && typeof node.payload === 'object'
}

function findExamples(node: unknown, location: string, found: ExampleCase[]): ExampleCase[] {
	if (Array.isArray(node)) {
		node.forEach((child, index) => findExamples(child, `${location}/${index}`, found))
		return found
	}
	if (!node || typeof node !== 'object') return found

	const record = node as Record<string, unknown>
	if (Array.isArray(record.examples)) {
		if (isMessage(record)) {
			record.examples.forEach((example: { payload?: unknown }, index) =>
				found.push({
					location: `${location}/examples/${index}`,
					schema: record.payload as object,
					example: example.payload,
				})
			)
		} else {
			const { examples, ...schema } = record
			examples.forEach((example, index) =>
				found.push({ location: `${location}/examples/${index}`, schema, example })
			)
		}
	}

	for (const [key, child] of Object.entries<unknown>(record)) {
		if (key === 'examples') continue
		findExamples(child, `${location}/${key}`, found)
	}
	return found
}

const exampleCases = findExamples(mergeApi(), '', [])

describe('API examples', () => {
	// The schemas use keywords that are for the docs and the type generator, such as `title` and `$defs`
	const ajv = new Ajv({ strict: false, allErrors: true })
	// AsyncAPI's format for timestamps
	ajv.addFormat('int64', { type: 'number', validate: (value: number) => Number.isSafeInteger(value) })

	test('there are examples to check', () => {
		expect(exampleCases.length).toBeGreaterThan(50)
	})

	test.each(exampleCases.map((exampleCase) => [exampleCase.location, exampleCase] as const))(
		'%s matches its schema',
		(_location, { schema, example }) => {
			const validate = ajv.compile(schema)
			validate(example)
			expect(validate.errors ?? []).toEqual([])
		}
	)
})
