import type { ChangeStreamDocument } from 'mongodb'
import {
	CollectionChangeFeed,
	createCollectionChangeStream,
	type ChangeStreamFactory,
	type ChangeStreamLike,
	type CollectionFeedHandle,
} from '@sofie-automation/corelib/dist/collectionChangeFeed'
import { getMongoClient, getMongoDb } from '../mongoConnection.js'
import { logger } from '../../logging.js'

// The change-stream feed primitive lives in corelib (so it can be reused, e.g. by the job-worker).
// This module is the meteor-side wiring: it supplies the mongo connection + logger and owns the
// process-global, ref-counted "one feed per collection" registry.
export {
	CollectionChangeFeed,
	createCollectionChangeStream,
	CHANGE_FEED_RESTART_BACKOFF_MS,
} from '@sofie-automation/corelib/dist/collectionChangeFeed'
export type {
	ChangeStreamFactory,
	ChangeStreamLike,
	CollectionFeedHandle,
} from '@sofie-automation/corelib/dist/collectionChangeFeed'

// --- Registry: one feed per collection -------------------------------------------------------------

const feeds = new Map<string, CollectionChangeFeed>()
/** Feeds which lost their last subscriber, whose change stream hasn't finished closing yet */
const closingFeeds = new Set<CollectionChangeFeed>()
/** Set once shutdown has stopped the feeds, after which no new streams should be opened */
let allFeedsStopped = false

function defaultCreateStream(collectionName: string): Promise<ChangeStreamLike> {
	return createCollectionChangeStream(getMongoClient(), getMongoDb(), collectionName)
}

/**
 * Subscribe to the (shared, ref-counted) change feed for a collection.
 * The feed is created on the first subscriber and torn down when the last one stops.
 * @param createStreamOverride Inject a custom change-stream factory (used by integration tests)
 */
export function subscribeToCollectionChangeFeed(
	collectionName: string,
	onChange: (change: ChangeStreamDocument<any>) => void,
	onResync: () => void,
	createStreamOverride?: ChangeStreamFactory
): CollectionFeedHandle {
	let feed = feeds.get(collectionName)
	if (!feed) {
		const newFeed = new CollectionChangeFeed(
			collectionName,
			createStreamOverride ?? (() => defaultCreateStream(collectionName)),
			() => {
				feeds.delete(collectionName)
				// Keep track of it until its stream has closed, so that shutdown can wait for that
				closingFeeds.add(newFeed)
				void newFeed.stop().finally(() => closingFeeds.delete(newFeed))
			},
			logger
		)
		// A feed created during shutdown starts stopped, so it never opens a stream
		if (allFeedsStopped) void newFeed.stop()
		feeds.set(collectionName, newFeed)
		feed = newFeed
	}
	return feed.subscribe(onChange, onResync)
}

/** Stop all the change feeds, eg when shutting down */
export async function stopAllCollectionChangeFeeds(): Promise<void> {
	allFeedsStopped = true
	const allFeeds = [...feeds.values(), ...closingFeeds]
	feeds.clear()
	logger.info(`Stopping ${allFeeds.length} change feeds`)
	await Promise.all(allFeeds.map(async (feed) => feed.stop()))
}

/** For tests/metrics: number of collections with an active feed */
export function getActiveChangeFeedCount(): number {
	return feeds.size
}
