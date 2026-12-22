import path from 'node:path'
import { defineConfig, type TestProjectInlineConfiguration } from 'vitest/config'

const packagesDir = path.join(import.meta.dirname, 'packages')

/** Integration tests need external services (eg a running Core), so are only included when explicitly requested */
const includeIntegrationTests = !!process.env.SOFIE_INTEGRATION_TESTS
/** The openapi tests need a server to test against, so are only included when run via `openapi/run_server_tests.mjs` (or `unit:no-server`) */
const includeOpenApiTests = !!process.env.SOFIE_OPENAPI_TESTS
/**
 * Comma separated list of the projects to run (eg `server-core-integration,shared-lib`), for when only some packages
 * need testing, such as the published libraries on newer node versions in CI. Runs every project when unset.
 */
const onlyProjects = (process.env.SOFIE_TEST_PROJECTS ?? '')
	.split(',')
	.map((name) => name.trim())
	.filter(Boolean)

/**
 * Resolve monorepo packages to their typescript sources (via the `sofie-source` export condition),
 * so tests don't need them to be built first.
 * The node environment resolves with the ssr conditions, and jsdom with the client conditions
 */
const serverConditions = ['sofie-source', 'node']
const clientConditions = ['sofie-source', 'module', 'browser', 'development|production'] // vite's defaultClientConditions

/**
 * Point imports of job-worker's built output at its sources. job-worker is still commonjs without a `sofie-source`
 * export, and the `require()` calls in its built output are left to node, which can't load the typescript sources
 * of the libraries it uses
 */
const jobWorkerSrcAlias = {
	find: /^@sofie-automation\/job-worker\/dist\/(.+?)(\.js)?$/,
	replacement: path.join(packagesDir, 'job-worker/src/$1'),
}

interface ProjectOptions {
	/** Directory of the package, if different to the name of the project */
	dir?: string
	/** Glob patterns (relative to the package) of the test files. Defaults to both `spec` and `test` files in `__tests__` */
	include?: string[]
	alias?: { find: string | RegExp; replacement: string }[]
	test?: TestProjectInlineConfiguration['test']
}

function packageProject(name: string, options: ProjectOptions = {}): TestProjectInlineConfiguration {
	return {
		extends: false,
		resolve: {
			conditions: clientConditions,
			alias: options.alias ?? [],
		},
		ssr: {
			resolve: { conditions: serverConditions },
		},
		test: {
			name,
			root: path.join(packagesDir, options.dir ?? name),
			include: options.include ?? ['src/**/__tests__/**/*.{spec,test}.{ts,js}'],
			exclude: ['**/node_modules/**', '**/dist/**', '**/integrationTests/**'],
			environment: 'node',
			...options.test,
		},
	}
}

/** Apply SOFIE_TEST_PROJECTS. Unknown names are an error, so that a typo doesn't quietly run nothing */
function selectProjects(projects: TestProjectInlineConfiguration[]): TestProjectInlineConfiguration[] {
	if (onlyProjects.length === 0) return projects

	const knownNames = projects.map(projectName)
	const unknownNames = onlyProjects.filter((name) => !knownNames.includes(name))
	if (unknownNames.length > 0) {
		throw new Error(
			`SOFIE_TEST_PROJECTS contains unknown projects: ${unknownNames.join(', ')}. Known projects: ${knownNames.join(', ')}`
		)
	}

	return projects.filter((project) => onlyProjects.includes(projectName(project) ?? ''))
}

function projectName(project: TestProjectInlineConfiguration): string | undefined {
	const name = project.test?.name
	return typeof name === 'object' ? name.label : name
}

export default defineConfig({
	test: {
		root: packagesDir,
		projects: selectProjects([
			packageProject('blueprints-integration', {
				include: ['src/**/__tests__/**/*.spec.{ts,js}'],
			}),
			packageProject('shared-lib'),
			packageProject('meteor-lib'),
			packageProject('mos-gateway'),
			packageProject('playout-gateway', {
				include: ['src/**/__tests__/**/*.spec.{ts,js}'],
			}),
			packageProject('live-status-gateway-api'),
			packageProject('client-sdk', {
				// Point the package's own #client-sdk imports at its sources, so tests don't need it to be built first
				alias: [{ find: /^#client-sdk\/(.+)\.js$/, replacement: path.join(packagesDir, 'client-sdk/src/$1') }],
			}),
			packageProject('corelib'),
			packageProject('server-core-integration', {
				include: ['src/**/__tests__/**/*.spec.{ts,js}'],
			}),
			packageProject('live-status-gateway'),
			packageProject('webui', {
				include: ['src/**/__tests__/**/*.{spec,test}.{ts,tsx,js}'],
				alias: [{ find: /^meteor\/(.*)$/, replacement: path.join(packagesDir, 'webui/src/meteor/$1') }],
				test: {
					environment: 'jsdom',
					setupFiles: ['./src/__mocks__/_setupMocks.ts', './src/client/__tests__/vitest-setup.ts'],
				},
			}),
			packageProject('job-worker', {
				test: {
					globalSetup: './src/__mocks__/global-setup.mjs',
					setupFiles: ['./src/__mocks__/_setupMocks.ts'],
				},
			}),

			packageProject('sofie-core', {
				alias: [jobWorkerSrcAlias],
				test: {
					// The integration tests need a real MongoDB, so run in their own project
					exclude: ['**/node_modules/**', '**/dist/**', '**/*.integration.test.{ts,js}'],
					globalSetup: './src/__mocks__/global-setup.mjs',
					setupFiles: ['./src/__mocks__/_setupMocks.ts'],
				},
			}),
			packageProject('sofie-core-integration', {
				dir: 'sofie-core',
				include: ['src/**/*.integration.test.{ts,js}'],
				alias: [jobWorkerSrcAlias],
				test: {
					// A single in-memory MongoDB replica set is booted for the whole project, and reused by every file
					globalSetup: './src/__mocks__/integration-global-setup.mjs',
					setupFiles: ['./src/__mocks__/_setupMocks.ts'],
					// These tests wait on real change-stream / replica-set I/O, which is slower than the 5s default under load.
					// The polling helpers (see `waitFor`) use a lower ceiling, so that they report a genuine hang
					testTimeout: 30000,
				},
			}),
			...(includeOpenApiTests
				? [
						packageProject('openapi', {
							include: ['src/**/__tests__/**/*.spec.{ts,js}'],
							test: { globalSetup: './vitest.global-setup.mjs' },
						}),
					]
				: []),

			...(includeIntegrationTests
				? [
						packageProject('mos-gateway-integration', {
							dir: 'mos-gateway',
							include: ['src/integrationTests/**/*.spec.{ts,js}'],
							test: { exclude: ['**/node_modules/**', '**/dist/**'] },
						}),
						packageProject('server-core-integration-integration', {
							dir: 'server-core-integration',
							include: ['src/integrationTests/**/*.spec.{ts,js}'],
							test: { exclude: ['**/node_modules/**', '**/dist/**'] },
						}),
					]
				: []),
		]),
		coverage: {
			// Opt-in per run with --coverage (as CI does), so that ordinary runs stay fast
			enabled: false,
			provider: 'v8',
			reportsDirectory: './coverage',
			reporter: ['text', 'lcov'],
			exclude: [
				'**/__tests__/**',
				'**/__mocks__/**',
				'**/node_modules/**',
				'**/dist/**',
				// These are relative to the project root when using `--project`, so match both forms
				'{openapi/,}client/ts/index.ts',
				'{openapi/,}client/ts/runtime.ts',
				'{openapi/,}client/ts/models/**',
				'{openapi/,}src/httpLogging*',
				'{openapi/,}src/checkServer*',
			],
			thresholds: {
				'blueprints-integration/src/**': {
					branches: 80,
					functions: 100,
					lines: 95,
					statements: 90,
				},
				'openapi/**': {
					branches: 60,
					functions: 60,
					lines: 60,
					statements: 60,
				},
				'playout-gateway/src/**': {
					branches: 100,
					functions: 100,
					lines: 100,
					statements: 100,
				},
			},
		},
	},
})
