module.exports = {
	globals: {},
	moduleFileExtensions: ['js', 'ts'],
	transform: {
		'^.+\\.(ts|tsx)$': [
			'ts-jest',
			{
				tsconfig: 'tsconfig.json',
				diagnostics: {
					ignoreCodes: [
						151002, // hybrid module kind (Node16/18/Next)
					],
				},
			},
		],
	},
	moduleNameMapper: {
		// Package-internal alias from the imports field of package.json, pointed at the sources instead of dist
		'^#lsg-client/(.+)\\.js$': '<rootDir>/src/$1',
		// Jest is not happy with esm modules, we need to point it to the source files instead
		'(.+)\\.js$': '$1',
	},
	testMatch: ['**/__tests__/**/*.(spec|test).(ts|js)'],
	testPathIgnorePatterns: ['integrationTests'],
	testEnvironment: 'node',
	// coverageThreshold: {
	// 	global: {
	// 		branches: 80,
	// 		functions: 100,
	// 		lines: 95,
	// 		statements: 90,
	// 	},
	// },
	coverageDirectory: './coverage/',
	coveragePathIgnorePatterns: ['/node_modules/', '/__tests__/'],
	coverageProvider: 'v8',
	collectCoverage: true,
	preset: 'ts-jest',
}
