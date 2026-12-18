/**
 * Creates a lock that runs functions sharing a key one at a time, in the order they were queued.
 * Functions with different keys still run in parallel.
 * The lock is held in memory, so it only orders calls within this process.
 */
export function createKeyedLock<TKey>(): <T>(key: TKey, fn: () => Promise<T>) => Promise<T> {
	const locks = new Map<TKey, Promise<unknown>>()

	return async function runWithLock<T>(key: TKey, fn: () => Promise<T>): Promise<T> {
		const previous = locks.get(key) ?? Promise.resolve()
		const current = previous.catch(() => undefined).then(fn)
		const tail = current.catch(() => undefined)
		locks.set(key, tail)
		try {
			return await current
		} finally {
			if (locks.get(key) === tail) locks.delete(key)
		}
	}
}
