import path from 'node:path'
import { defineConfig, type TestProjectInlineConfiguration } from 'vitest/config'

const packagesDir = path.join(import.meta.dirname, 'packages')

/** Integration tests need external services (eg a running Core), so are only included when explicitly requested */
const includeIntegrationTests = !!process.env.SOFIE_INTEGRATION_TESTS

/**
 * Resolve monorepo packages to their typescript sources (via the `sofie-source` export condition),
 * so tests don't need them to be built first
 */
const sourceConditions = ['sofie-source', 'node']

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
			conditions: sourceConditions,
			alias: options.alias ?? [],
		},
		ssr: {
			// The node environment resolves using the ssr conditions
			resolve: { conditions: sourceConditions },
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

export default defineConfig({
	test: {
		root: packagesDir,
		projects: [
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
			packageProject('corelib'),

			...(includeIntegrationTests
				? [
						packageProject('mos-gateway-integration', {
							dir: 'mos-gateway',
							include: ['src/integrationTests/**/*.spec.{ts,js}'],
							test: { exclude: ['**/node_modules/**', '**/dist/**'] },
						}),
					]
				: []),
		],
		coverage: {
			// Opt-in per run with --coverage (as CI does), so that ordinary runs stay fast
			enabled: false,
			provider: 'v8',
			reportsDirectory: './coverage',
			reporter: ['text', 'lcov'],
			exclude: ['**/__tests__/**', '**/__mocks__/**', '**/node_modules/**', '**/dist/**'],
			thresholds: {
				'blueprints-integration/src/**': {
					branches: 80,
					functions: 100,
					lines: 95,
					statements: 90,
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
