import { test as baseTest } from 'vitest'

export interface TestLifetimeFixtures {
	/**
	 * The lifetime of the test, for anything started during it (observers, publications, debounces) so that it is
	 * released when the test ends rather than leaking into the next one.
	 *
	 * Unlike vitest's own `signal`, which is only aborted if the test times out or the run is cancelled, this is
	 * also aborted once the test has finished, whether it passed or failed.
	 */
	lifetime: AbortSignal
}

/** vitest's `test`, extended with a `lifetime` signal for the test */
export const test = baseTest.extend<TestLifetimeFixtures>({
	lifetime: async ({ signal }, use) => {
		const finished = new AbortController()

		await use(AbortSignal.any([signal, finished.signal]))

		finished.abort(new Error('Test has finished'))
	},
})
