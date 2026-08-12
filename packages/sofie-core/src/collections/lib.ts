import { CollectionName } from '@sofie-automation/corelib/dist/dataModel/Collections'
import { getHash } from '@sofie-automation/corelib/dist/hash'
import { MongoFieldSpecifierOnes } from '@sofie-automation/corelib/dist/mongo'
import { ProtectedString } from '@sofie-automation/corelib/dist/protectedString'
import _ from 'underscore'
import { stringifyObjects } from '@sofie-automation/corelib/dist/lib'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import { logger } from '../logging'
import { runOnAbort } from '../lib/observerLifetime'
import { AsyncOnlyMongoCollection, AsyncOnlyReadOnlyMongoCollection } from './collection'
import { SofieError } from '@sofie-automation/corelib/dist/error'

const ObserveChangeBufferTimeout = 2000

export const Collections = new Map<CollectionName, AsyncOnlyReadOnlyMongoCollection<any>>()
export function registerCollection(name: CollectionName, collection: AsyncOnlyReadOnlyMongoCollection<any>): void {
	if (Collections.has(name)) throw new SofieError(500, `Cannot re-register collection "${name}"`)
	Collections.set(name, collection)
}
export function getCollectionKey(collection: AsyncOnlyReadOnlyMongoCollection<any>): CollectionName {
	const o = Array.from(Collections.entries()).find(
		([_key, col]) => col === collection || col.mutableCollection === collection
	)
	if (!o) throw new SofieError(500, `Collection "${collection.name}" not found in Collections!`)
	return o[0] // collectionName
}

export async function ObserveChangesForHash<DBInterface extends { _id: ProtectedString<any> }>(
	collection: AsyncOnlyMongoCollection<DBInterface>,
	hashName: keyof DBInterface,
	hashFields: (keyof DBInterface)[],
	signal: AbortSignal,
	skipEnsureUpdatedOnStart?: boolean
): Promise<void> {
	const doUpdate = async (obj: DBInterface): Promise<void> => {
		const newHash = calculateObservedHash(obj, hashFields)

		if (newHash !== String(obj[hashName])) {
			logger.debug(`Updating hash: ${obj._id} ${String(hashName)}:${newHash}`)
			const update: Partial<DBInterface> = {}
			update[hashName] = newHash as any
			await collection.updateAsync(obj._id, { $set: update })
		}
	}

	await ObserveChangesHelper(
		collection,
		hashFields,
		doUpdate,
		ObserveChangeBufferTimeout,
		signal,
		skipEnsureUpdatedOnStart
	)
}

function calculateObservedHash<DBInterface>(obj: DBInterface, hashFields: (keyof DBInterface)[]): string {
	return getHash(stringifyObjects(_.pick(obj, ...(hashFields as string[]))))
}

/**
 * Wait for `ObserveChangesForHash` to update the hash of a document.
 * The observer doesn't catch every write (eg inserts), so if it takes too long we update the hash ourselves.
 */
export async function waitForObservedHash<DBInterface extends { _id: ProtectedString<any> }>(
	collection: AsyncOnlyMongoCollection<DBInterface>,
	id: DBInterface['_id'],
	hashName: keyof DBInterface,
	hashFields: (keyof DBInterface)[],
	timeoutMs = ObserveChangeBufferTimeout + 500
): Promise<void> {
	const pollInterval = 100
	const deadline = Date.now() + timeoutMs

	while (true) {
		const obj = await collection.findOneAsync(id)
		if (!obj) return

		const expectedHash = calculateObservedHash(obj, hashFields)
		if (String(obj[hashName]) === expectedHash) return

		if (Date.now() >= deadline) {
			logger.debug(`Hash ${String(hashName)} of ${obj._id} was not updated in time, updating it directly`)
			const update: Partial<DBInterface> = {}
			update[hashName] = expectedHash as any
			await collection.updateAsync(obj._id, { $set: update })
			return
		}

		await new Promise<void>((resolve) => setTimeout(resolve, pollInterval))
	}
}

export async function ObserveChangesHelper<DBInterface extends { _id: ProtectedString<any> }>(
	collection: AsyncOnlyMongoCollection<DBInterface>,
	watchFields: (keyof DBInterface)[],
	doUpdate: (doc: DBInterface) => Promise<void>,
	changeDebounce: number,
	signal: AbortSignal,
	skipEnsureUpdatedOnStart?: boolean
): Promise<void> {
	const observedChangesTimeouts = new Map<DBInterface['_id'], NodeJS.Timeout>()
	runOnAbort(signal, () => {
		for (const timeout of observedChangesTimeouts.values()) clearTimeout(timeout)
		observedChangesTimeouts.clear()
	})

	const projection: MongoFieldSpecifierOnes<DBInterface> = {}
	for (const field of watchFields) {
		projection[field] = 1
	}

	await collection.observeChanges(
		{},
		{
			changed: (id: DBInterface['_id'], changedFields) => {
				if (Object.keys(changedFields).length > 0) {
					const data: NodeJS.Timeout | undefined = observedChangesTimeouts.get(id)
					if (data !== undefined) {
						// Already queued, so do nothing
					} else {
						// Schedule update
						observedChangesTimeouts.set(
							id,
							setTimeout(() => {
								// This looks like a race condition, but is safe as the data for the 'lost' change will still be loaded below
								observedChangesTimeouts.delete(id)

								// Perform hash update
								collection
									.findOneAsync(id)
									.then(async (doc) => {
										if (doc) {
											await doUpdate(doc)
										}
									})
									.catch((e) => {
										logger.error(
											`Failed to run ObserveChangesHelper for ${
												collection.name
											}#${id}: ${stringifyError(e)}`
										)
									})
							}, changeDebounce)
						)
					}
				}
			},
		},
		{ projection, signal }
	)

	if (!skipEnsureUpdatedOnStart) {
		const existing = await collection.findFetchAsync({})
		await Promise.all(existing.map(async (doc) => doUpdate(doc)))
	}
}
