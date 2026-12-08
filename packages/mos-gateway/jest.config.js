module.exports = {
	globals: {},
	moduleFileExtensions: ['js', 'mjs', 'ts'],
	transform: {
		'^.+\\.(ts|tsx)$': [
			'ts-jest',
			{
				tsconfig: 'tsconfig.json',
				diagnostics: {
					ignoreCodes: [
						151002, // hybrid module kind (Node16/18/Next)
						2823, // Import attributes not supported in CJS mode (ts-jest forces CJS, emits require() anyway)
					],
				},
			},
		],
		'^.+\\.(js|mjs)$': [
			'babel-jest',
			{ plugins: ['@babel/plugin-transform-modules-commonjs'], babelrc: false, configFile: false },
		],
	},
	// These dependencies are ESM-only, so need transforming to CJS for jest
	transformIgnorePatterns: [
		'node_modules/(?!(@kubernetes/client-node|@jsep-plugin|openid-client|jose|oauth4webapi|socks-proxy-agent|agent-base)/)',
		'\\.pnp\\.[^\\/]+$',
	],
	moduleNameMapper: {
		// Jest is not happy with esm modules, we need to point it to the source files instead
		'(.+)\\.js$': '$1',
	},
	testMatch: ['**/__tests__/**/*.(spec|test).(ts|js)'],
	testPathIgnorePatterns: ['integrationTests'],
	testEnvironment: 'node',
	testEnvironmentOptions: {
		// Resolve monorepo packages to their typescript source
		customExportConditions: ['sofie-source', 'node', 'node-addons'],
	},
	// coverageThreshold: {
	// 	global: {
	// 		branches: 80,
	// 		functions: 100,
	// 		lines: 95,
	// 		statements: 90,
	// 	},
	// },
	coverageDirectory: './coverage/',
	coverageProvider: 'v8',
	collectCoverage: true,
	preset: 'ts-jest',
}
