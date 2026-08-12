import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import type { RundownPlaylistActivationId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { sleep } from '../../../lib/lib'

/** Subscriptions handed out by the mocked publication, so tests can drive and inspect them */
interface FakeSubscription {
	activationId: RundownPlaylistActivationId
	/** The lifetime the subscription was given */
	signal: AbortSignal
	/** Simulates the upstream publishing its documents */
	publish: (count: number) => void
}
let subscriptions: FakeSubscription[] = []
/** Blocks the next subscribe, so the "aborted mid-subscribe" case can be exercised */
let pendingSubscribe: PromiseWithResolvers<void> | undefined

vi.mock('../../partInstancesUI/publication', () => ({
	observeUIPartInstances: vi.fn(
		async (
			activationId: RundownPlaylistActivationId,
			collection: { insert: (doc: any) => void; remove: (selector: any) => void },
			signal: AbortSignal,
			onChanged?: () => void
		): Promise<void> => {
			if (pendingSubscribe) await pendingSubscribe.promise

			const subscription: FakeSubscription = {
				activationId,
				signal,
				publish: (count: number) => {
					for (let i = 0; i < count; i++) {
						collection.insert({ _id: protectString(`${activationId}_${i}`) })
					}
					onChanged?.()
				},
			}
			subscriptions.push(subscription)
		}
	),
}))

import { PartInstancesForActivationObserver } from '../rundownContentObserver'
import { createReactiveContentCache, type ContentCache } from '../reactiveContentCache'

const ACTIVATION_A = protectString<RundownPlaylistActivationId>('activationA')
const ACTIVATION_B = protectString<RundownPlaylistActivationId>('activationB')

/** Longer than the observer's internal debounce */
const AFTER_DEBOUNCE = 50

describe('PartInstancesForActivationObserver', () => {
	let cache: ContentCache
	let onChanged: Mock
	let abort: AbortController

	beforeEach(() => {
		subscriptions = []
		pendingSubscribe = undefined
		cache = createReactiveContentCache()
		onChanged = vi.fn()
		abort = new AbortController()
	})

	it('does not subscribe while the playlist is inactive', async () => {
		const observer = new PartInstancesForActivationObserver(cache, abort.signal, onChanged)

		observer.setActivation(undefined)
		await sleep(AFTER_DEBOUNCE)

		expect(subscriptions).toHaveLength(0)
		abort.abort()
	})

	it('subscribes for the activation, and feeds the cache', async () => {
		const observer = new PartInstancesForActivationObserver(cache, abort.signal, onChanged)

		observer.setActivation(ACTIVATION_A)
		await sleep(AFTER_DEBOUNCE)

		expect(subscriptions).toHaveLength(1)
		expect(subscriptions[0].activationId).toBe(ACTIVATION_A)

		subscriptions[0].publish(2)
		expect(cache.PartInstances.findFetch({})).toHaveLength(2)
		expect(onChanged).toHaveBeenCalled()

		abort.abort()
	})

	it('resubscribes when the activation changes, discarding the previous instances', async () => {
		const observer = new PartInstancesForActivationObserver(cache, abort.signal, onChanged)

		observer.setActivation(ACTIVATION_A)
		await sleep(AFTER_DEBOUNCE)
		subscriptions[0].publish(2)
		expect(cache.PartInstances.findFetch({})).toHaveLength(2)

		observer.setActivation(ACTIVATION_B)
		await sleep(AFTER_DEBOUNCE)

		expect(subscriptions[0].signal.aborted).toBe(true)
		expect(subscriptions).toHaveLength(2)
		expect(subscriptions[1].activationId).toBe(ACTIVATION_B)
		// the previous activation's instances must not linger
		expect(cache.PartInstances.findFetch({})).toHaveLength(0)

		abort.abort()
	})

	it('unsubscribes and clears when the playlist is deactivated', async () => {
		const observer = new PartInstancesForActivationObserver(cache, abort.signal, onChanged)

		observer.setActivation(ACTIVATION_A)
		await sleep(AFTER_DEBOUNCE)
		subscriptions[0].publish(2)

		observer.setActivation(undefined)
		await sleep(AFTER_DEBOUNCE)

		expect(subscriptions[0].signal.aborted).toBe(true)
		expect(subscriptions).toHaveLength(1)
		expect(cache.PartInstances.findFetch({})).toHaveLength(0)
		// the consumer must be told, or it would keep publishing the stale instances
		expect(onChanged).toHaveBeenCalled()

		abort.abort()
	})

	it('ignores being told the same activation again', async () => {
		const observer = new PartInstancesForActivationObserver(cache, abort.signal, onChanged)

		observer.setActivation(ACTIVATION_A)
		await sleep(AFTER_DEBOUNCE)
		observer.setActivation(ACTIVATION_A)
		await sleep(AFTER_DEBOUNCE)

		expect(subscriptions).toHaveLength(1)
		expect(subscriptions[0].signal.aborted).toBe(false)

		abort.abort()
	})

	it('stops its subscription when its signal aborts', async () => {
		const observer = new PartInstancesForActivationObserver(cache, abort.signal, onChanged)
		observer.setActivation(ACTIVATION_A)
		await sleep(AFTER_DEBOUNCE)

		abort.abort()

		expect(subscriptions[0].signal.aborted).toBe(true)
	})

	it('does not leak a subscription that completes after its signal aborted', async () => {
		pendingSubscribe = Promise.withResolvers<void>()
		const observer = new PartInstancesForActivationObserver(cache, abort.signal, onChanged)
		observer.setActivation(ACTIVATION_A)

		// abort while the subscribe is still in flight
		await sleep(AFTER_DEBOUNCE)
		abort.abort()
		pendingSubscribe.resolve()
		await sleep(AFTER_DEBOUNCE)

		expect(subscriptions).toHaveLength(1)
		expect(subscriptions[0].signal.aborted).toBe(true)
	})

	it('does not subscribe at all if aborted before the debounce elapses', async () => {
		const observer = new PartInstancesForActivationObserver(cache, abort.signal, onChanged)

		observer.setActivation(ACTIVATION_A)
		abort.abort()
		await sleep(AFTER_DEBOUNCE)

		expect(subscriptions).toHaveLength(0)
	})
})
