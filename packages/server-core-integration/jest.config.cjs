module.exports = {
	globals: {},
	moduleFileExtensions: ['ts', 'js', 'mjs'],
	transform: {
		'^.+\\.(ts|tsx)$': [
			'ts-jest',
			{
				tsconfig: 'tsconfig.json',
				diagnostics: {
					ignoreCodes: [
						151002, // hybrid module kind (Node16/18/Next)
						2823, // Import attributes not supported in CJS mode (ts-jest forces CJS, emits require() anyway)
						7006, // Parameter implicitly has an 'any' type
						7016, // Some import errors with underscore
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
		'(.+)\\.js$': '$1',
	},
	testMatch: ['**/__tests__/**/*.spec.(ts|js)'],
	testPathIgnorePatterns: ['integrationTests'],
	testEnvironment: 'node',
	testEnvironmentOptions: {
		// Resolve monorepo packages to their typescript source
		customExportConditions: ['sofie-source', 'node', 'node-addons'],
	},
	coverageThreshold: {
		global: {
			branches: 0,
			functions: 0,
			lines: 0,
			statements: 0,
		},
	},
	coverageDirectory: './coverage/',
	coverageProvider: 'v8',
	collectCoverage: true,
	coveragePathIgnorePatterns: ['/node_modules/', 'd.ts'],
	preset: 'ts-jest',
}
