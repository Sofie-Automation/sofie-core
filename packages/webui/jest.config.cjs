module.exports = {
	setupFilesAfterEnv: [
		'./src/__mocks__/_setupMocks.ts',
		'<rootDir>/src/client/__tests__/jest-setup.cjs',
		'@testing-library/jest-dom',
	],
	globals: {},
	moduleFileExtensions: ['js', 'ts', 'tsx'],
	moduleNameMapper: {
		// Jest cannot load a stylesheet; components only import theirs for the side effect
		'\\.(css|scss|sass)$': '<rootDir>/src/__mocks__/styleMock.ts',
		'sha.js': 'sha.js',
		'meteor/(.*)': '<rootDir>/src/meteor/$1',
		'(.+)\\.js$': '$1',
	},
	transform: {
		'^.+\\.(ts|tsx)$': [
			'ts-jest',
			{
				tsconfig: 'tsconfig.jest.json',
				diagnostics: {
					ignoreCodes: [
						151002, // hybrid module kind (Node16/18/Next)
						2823, // Import attributes not supported in CJS mode (ts-jest forces CJS, emits require() anyway)
					],
				},
			},
		],
		'^.+\\.(js|jsx)$': ['babel-jest', { presets: [['@babel/preset-env', { targets: { node: 'current' } }]] }],
	},
	transformIgnorePatterns: ['node_modules/(?!(nanoid|query-string|filter-obj|split-on-first)/)', '\\.pnp\\.[^\\/]+$'],
	testMatch: ['**/__tests__/**/*.(spec|test).(ts|tsx|js)'],
	testPathIgnorePatterns: ['integrationTests'],
	testEnvironment: 'jsdom',
	testEnvironmentOptions: {
		// Resolve monorepo packages to their typescript source
		customExportConditions: ['sofie-source', 'browser'],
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
