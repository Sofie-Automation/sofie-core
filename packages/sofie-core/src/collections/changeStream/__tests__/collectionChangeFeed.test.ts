import type { ChangeStreamLike } from '@sofie-automation/corelib/dist/collectionChangeFeed'
import {
	getActiveChangeFeedCount,
	stopAllCollectionChangeFeeds,
	subscribeToCollectionChangeFeed,
} from '../collectionChangeFeed'

function makeFakeStream(): ChangeStreamLike {
	return {
		on: jest.fn(),
		close: jest.fn(async () => undefined),
	}
}

describe('collectionChangeFeed registry', () => {
	test('does not open new streams once all the feeds have been stopped', async () => {
		const stream = makeFakeStream()
		const createStream = jest.fn(() => stream)
		subscribeToCollectionChangeFeed('before', jest.fn(), jest.fn(), createStream)
		expect(createStream).toHaveBeenCalledTimes(1)

		await stopAllCollectionChangeFeeds()
		expect(stream.close).toHaveBeenCalledTimes(1)
		expect(getActiveChangeFeedCount()).toBe(0)

		// eg an observer which was still being set up during startup
		const lateCreateStream = jest.fn(() => makeFakeStream())
		subscribeToCollectionChangeFeed('after', jest.fn(), jest.fn(), lateCreateStream)
		expect(lateCreateStream).not.toHaveBeenCalled()
	})
})
