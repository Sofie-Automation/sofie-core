import { describe, expect, vi, type Mock } from 'vitest'
import { InMemoryMongoCollection } from '@sofie-automation/corelib/dist/memoryCollection/index'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import type { ProtectedString } from '@sofie-automation/corelib/dist/protectedString'
import { CustomPublishToCollection, observeCustomPublication } from '../observeCustomPublication'
import type { CustomPublish } from '../publish'
import { setUpCollectionOptimizedObserver } from '../optimizedObserverCollection'
import { optimizedObserverCountSubscribers } from '../optimizedObserverBase'
import type { CustomPublishCollection } from '../customPublishCollection'
import { sleep } from '../../lib'
import { createChildAbort, runOnAbort } from '../../observerLifetime'
import { test } from '../../../__mocks__/helpers/testLifetime'

type TestDocId = ProtectedString<'TestDoc'>
interface TestDoc {
	_id: TestDocId
	name: string
	rank?: number
}

function makeCollection(): InMemoryMongoCollection<TestDoc> {
	return new InMemoryMongoCollection<TestDoc>('testDocs')
}

function doc(id: string, name: string, rank?: number): TestDoc {
	return { _id: protectString<TestDocId>(id), name, ...(rank !== undefined ? { rank } : {}) }
}

describe('CustomPublishToCollection', () => {
	test('is not ready until initialised', ({ lifetime }) => {
		const receiver = new CustomPublishToCollection(makeCollection(), lifetime)

		expect(receiver.isReady).toBe(false)

		receiver.init([])
		expect(receiver.isReady).toBe(true)
	})

	test('populates the collection on init', ({ lifetime }) => {
		const collection = makeCollection()
		const receiver = new CustomPublishToCollection(collection, lifetime)

		receiver.init([doc('a', 'Doc A'), doc('b', 'Doc B')])

		expect(collection.findFetch({}).sort((x, y) => x.name.localeCompare(y.name))).toEqual([
			doc('a', 'Doc A'),
			doc('b', 'Doc B'),
		])
	})

	test('clears anything already in the collection on init', ({ lifetime }) => {
		const collection = makeCollection()
		collection.insert(doc('stale', 'Stale'))
		const receiver = new CustomPublishToCollection(collection, lifetime)

		receiver.init([doc('a', 'Doc A')])

		expect(collection.findFetch({})).toEqual([doc('a', 'Doc A')])
	})

	test('rejects a second init', ({ lifetime }) => {
		const receiver = new CustomPublishToCollection(makeCollection(), lifetime)
		receiver.init([])

		expect(() => receiver.init([])).toThrow(/already been initialised/)
	})

	test('rejects changes before init', ({ lifetime }) => {
		const receiver = new CustomPublishToCollection(makeCollection(), lifetime)

		expect(() => receiver.changed({ added: [], changed: [], removed: [] })).toThrow(/not been initialised/)
	})

	describe('applying changes', () => {
		test('adds, updates and removes documents', ({ lifetime }) => {
			const collection = makeCollection()
			const receiver = new CustomPublishToCollection(collection, lifetime)
			receiver.init([doc('a', 'Doc A'), doc('b', 'Doc B')])

			receiver.changed({
				added: [doc('c', 'Doc C')],
				changed: [{ _id: protectString<TestDocId>('a'), name: 'Doc A renamed' }],
				removed: [protectString<TestDocId>('b')],
			})

			expect(collection.findOne(protectString<TestDocId>('a'))).toEqual(doc('a', 'Doc A renamed'))
			expect(collection.findOne(protectString<TestDocId>('b'))).toBeUndefined()
			expect(collection.findOne(protectString<TestDocId>('c'))).toEqual(doc('c', 'Doc C'))
		})

		test('merges a partial change, leaving untouched fields alone', ({ lifetime }) => {
			const collection = makeCollection()
			const receiver = new CustomPublishToCollection(collection, lifetime)
			receiver.init([doc('a', 'Doc A', 5)])

			receiver.changed({
				added: [],
				changed: [{ _id: protectString<TestDocId>('a'), rank: 7 }],
				removed: [],
			})

			expect(collection.findOne(protectString<TestDocId>('a'))).toEqual(doc('a', 'Doc A', 7))
		})

		/**
		 * The upstream diff marks a field that has gone away by setting it to undefined, so it has to
		 * be removed from the document rather than stored as an undefined value.
		 */
		test('unsets a field whose new value is undefined', ({ lifetime }) => {
			const collection = makeCollection()
			const receiver = new CustomPublishToCollection(collection, lifetime)
			receiver.init([doc('a', 'Doc A', 5)])

			receiver.changed({
				added: [],
				changed: [{ _id: protectString<TestDocId>('a'), rank: undefined }],
				removed: [],
			})

			const updated = collection.findOne(protectString<TestDocId>('a'))
			expect(updated).toEqual(doc('a', 'Doc A'))
			expect(updated && Object.hasOwn(updated, 'rank')).toBe(false)
		})

		test('replaces a document that is re-added', ({ lifetime }) => {
			const collection = makeCollection()
			const receiver = new CustomPublishToCollection(collection, lifetime)
			receiver.init([doc('a', 'Doc A', 5)])

			receiver.changed({ added: [doc('a', 'Doc A again')], changed: [], removed: [] })

			expect(collection.findOne(protectString<TestDocId>('a'))).toEqual(doc('a', 'Doc A again'))
		})
	})

	describe('change notification', () => {
		test('fires once per batch rather than once per document', ({ lifetime }) => {
			const onChanged = vi.fn()
			const receiver = new CustomPublishToCollection(makeCollection(), lifetime, onChanged)

			receiver.init([doc('a', 'Doc A'), doc('b', 'Doc B')])
			expect(onChanged).toHaveBeenCalledTimes(1)

			receiver.changed({
				added: [doc('c', 'Doc C'), doc('d', 'Doc D')],
				changed: [{ _id: protectString<TestDocId>('a'), name: 'renamed' }],
				removed: [protectString<TestDocId>('b')],
			})
			expect(onChanged).toHaveBeenCalledTimes(2)
		})
	})

	describe('when its signal aborts', () => {
		test('stops writing to the collection, and notifying', ({ lifetime }) => {
			const abort = createChildAbort(lifetime)
			const collection = makeCollection()
			const onChanged = vi.fn()
			const receiver = new CustomPublishToCollection(collection, abort.signal, onChanged)
			receiver.init([doc('a', 'Doc A')])
			onChanged.mockClear()

			abort.abort()
			receiver.changed({ added: [doc('b', 'Doc B')], changed: [], removed: [] })

			expect(collection.findFetch({})).toEqual([doc('a', 'Doc A')])
			expect(onChanged).not.toHaveBeenCalled()
		})

		test('releases anything waiting for the initial documents', async ({ lifetime }) => {
			const abort = createChildAbort(lifetime)
			const receiver = new CustomPublishToCollection(makeCollection(), abort.signal)

			abort.abort()

			await expect(receiver.whenReady).resolves.toBeUndefined()
			expect(receiver.isReady).toBe(false)
		})
	})
})

describe('observeCustomPublication', () => {
	test('unsubscribes when the signal aborts, like a Mongo observer', async ({ lifetime }) => {
		const abort = createChildAbort(lifetime)
		const collection = makeCollection()
		const onStop = vi.fn()

		await observeCustomPublication(
			collection,
			async (receiver) => {
				runOnAbort(receiver.signal, onStop)
				receiver.init([doc('a', 'Doc A')])
			},
			abort.signal
		)

		expect(collection.findFetch({})).toEqual([doc('a', 'Doc A')])
		expect(onStop).not.toHaveBeenCalled()

		abort.abort()
		expect(onStop).toHaveBeenCalledTimes(1)
	})

	test('does not subscribe if the signal has already aborted', async () => {
		const setUpObserver = vi.fn(async () => undefined)

		await observeCustomPublication(makeCollection(), setUpObserver, AbortSignal.abort())

		expect(setUpObserver).not.toHaveBeenCalled()
	})

	test('resolves if the signal aborts before the initial documents arrive', async ({ lifetime }) => {
		const abort = createChildAbort(lifetime)

		// This upstream never publishes anything
		const observing = observeCustomPublication(makeCollection(), async () => undefined, abort.signal)
		abort.abort()

		await expect(observing).resolves.toBeUndefined()
	})

	test('keeps the collection up to date as the upstream publishes', async ({ lifetime }) => {
		const collection = makeCollection()
		let upstream: CustomPublish<TestDoc> | undefined

		await observeCustomPublication(
			collection,
			async (receiver) => {
				upstream = receiver
				receiver.init([doc('a', 'Doc A')])
			},
			lifetime
		)

		upstream?.changed({ added: [doc('b', 'Doc B')], changed: [], removed: [] })

		expect(
			collection
				.findFetch({})
				.map((d) => d.name)
				.sort()
		).toEqual(['Doc A', 'Doc B'])
	})

	/**
	 * The tests above drive the receiver by hand. These check the thing that actually matters: that
	 * it behaves as a real subscriber of a real optimized observer - joining the shared one rather
	 * than starting a second, and unsubscribing when the signal aborts.
	 */
	describe('against a real optimized observer', () => {
		interface TestArgs {
			readonly id: string
		}

		/** setUpCollectionOptimizedObserver namespaces the identifier it registers the observer under */
		function observerKey(identifier: string): string {
			return `pub_collection_${identifier}`
		}

		function setUpTestObserver(
			identifier: string,
			docs: TestDoc[]
		): {
			subscribe: (receiver: CustomPublish<TestDoc>) => Promise<void>
			setupObservers: Mock
			publish: (newDocs: TestDoc[]) => void
		} {
			let triggerUpdate: ((props: Record<string, never>) => void) | undefined
			let current = docs

			const setupObservers = vi.fn(async (_args: TestArgs, triggerUpdate0: any) => {
				triggerUpdate = triggerUpdate0
			})

			const manipulateData = async (
				_args: TestArgs,
				_state: Partial<Record<string, never>>,
				collection: CustomPublishCollection<TestDoc>
			) => {
				collection.remove(null)
				for (const doc of current) collection.replace(doc)
			}

			return {
				setupObservers,
				subscribe: async (receiver) =>
					setUpCollectionOptimizedObserver<TestDoc, TestArgs, Record<string, never>, Record<string, never>>(
						identifier,
						{ id: identifier },
						setupObservers as any,
						manipulateData,
						receiver,
						0
					),
				publish: (newDocs) => {
					current = newDocs
					triggerUpdate?.({})
				},
			}
		}

		test('receives the observer output, and further updates', async ({ lifetime }) => {
			const collection = makeCollection()
			const upstream = setUpTestObserver('test_observe_updates', [doc('a', 'Doc A')])

			await observeCustomPublication(collection, upstream.subscribe, lifetime)
			expect(collection.findFetch({})).toEqual([doc('a', 'Doc A')])

			upstream.publish([doc('a', 'Doc A renamed'), doc('b', 'Doc B')])
			await sleep(20)

			expect(collection.findOne(protectString<TestDocId>('a'))).toEqual(doc('a', 'Doc A renamed'))
			expect(collection.findOne(protectString<TestDocId>('b'))).toEqual(doc('b', 'Doc B'))
		})

		test('joins the existing observer rather than starting another', async ({ lifetime }) => {
			const identifier = 'test_observe_shared'
			const upstream = setUpTestObserver(identifier, [doc('a', 'Doc A')])

			const first = makeCollection()
			const second = makeCollection()
			await observeCustomPublication(first, upstream.subscribe, lifetime)
			await observeCustomPublication(second, upstream.subscribe, lifetime)

			// one observer doing the work, two subscribers reading it
			expect(upstream.setupObservers).toHaveBeenCalledTimes(1)
			expect(optimizedObserverCountSubscribers(observerKey(identifier))).toBe(2)
			// both are populated by the time they resolve, including the one that joined an
			// already-running observer and is therefore initialised on a later tick
			expect(first.findFetch({})).toEqual([doc('a', 'Doc A')])
			expect(second.findFetch({})).toEqual([doc('a', 'Doc A')])
		})

		test('unsubscribes from the shared observer when the signal aborts', async ({ lifetime }) => {
			const identifier = 'test_observe_unsubscribe'
			const upstream = setUpTestObserver(identifier, [doc('a', 'Doc A')])

			const abortA = createChildAbort(lifetime)
			const abortB = createChildAbort(lifetime)
			await observeCustomPublication(makeCollection(), upstream.subscribe, abortA.signal)
			await observeCustomPublication(makeCollection(), upstream.subscribe, abortB.signal)
			expect(optimizedObserverCountSubscribers(observerKey(identifier))).toBe(2)

			abortA.abort()
			expect(optimizedObserverCountSubscribers(observerKey(identifier))).toBe(1)

			abortB.abort()
			expect(optimizedObserverCountSubscribers(observerKey(identifier))).toBe(0)

			await sleep(20)
		})

		test('resolves without leaving a subscription when the signal aborts during setup', async ({ lifetime }) => {
			const identifier = 'test_observe_abort_during_setup'
			const upstream = setUpTestObserver(identifier, [doc('a', 'Doc A')])
			const abort = createChildAbort(lifetime)

			const observing = observeCustomPublication(makeCollection(), upstream.subscribe, abort.signal)
			expect(optimizedObserverCountSubscribers(observerKey(identifier))).toBe(1)
			abort.abort()

			await expect(observing).resolves.toBeUndefined()
			expect(optimizedObserverCountSubscribers(observerKey(identifier))).toBeNull()
		})
	})

	test('does not leak a subscription when setting up fails', async ({ lifetime }) => {
		const onStop = vi.fn()

		await expect(
			observeCustomPublication(
				makeCollection(),
				async (receiver) => {
					runOnAbort(receiver.signal, onStop)
					throw new Error('upstream boom')
				},
				lifetime
			)
		).rejects.toThrow('upstream boom')

		expect(onStop).toHaveBeenCalledTimes(1)
	})
})
