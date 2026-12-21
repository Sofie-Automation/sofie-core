import { describe, test, expect, vi } from 'vitest'
import type { ChangeStreamLike } from '@sofie-automation/corelib/dist/collectionChangeFeed'
import {
	getActiveChangeFeedCount,
	stopAllCollectionChangeFeeds,
	subscribeToCollectionChangeFeed,
} from '../collectionChangeFeed.js'

function makeFakeStream(): ChangeStreamLike {
	return {
		on: vi.fn(),
		close: vi.fn(async () => undefined),
	}
}

describe('collectionChangeFeed registry', () => {
	test('does not open new streams once all the feeds have been stopped', async () => {
		const stream = makeFakeStream()
		const createStream = vi.fn(() => stream)
		subscribeToCollectionChangeFeed('before', vi.fn(), vi.fn(), createStream)
		expect(createStream).toHaveBeenCalledTimes(1)

		await stopAllCollectionChangeFeeds()
		expect(stream.close).toHaveBeenCalledTimes(1)
		expect(getActiveChangeFeedCount()).toBe(0)

		// eg an observer which was still being set up during startup
		const lateCreateStream = vi.fn(() => makeFakeStream())
		subscribeToCollectionChangeFeed('after', vi.fn(), vi.fn(), lateCreateStream)
		expect(lateCreateStream).not.toHaveBeenCalled()
	})
})
