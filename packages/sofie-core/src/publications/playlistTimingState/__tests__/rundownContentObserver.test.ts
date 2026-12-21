import { describe, expect, beforeEach, vi, type Mock } from 'vitest'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import type { RundownPlaylistActivationId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { sleep } from '../../../lib/lib'
import { createChildAbort } from '../../../lib/observerLifetime'
import { test } from '../../../__mocks__/helpers/testLifetime'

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

	beforeEach(() => {
		subscriptions = []
		pendingSubscribe = undefined
		cache = createReactiveContentCache()
		onChanged = vi.fn()
	})

	test('does not subscribe while the playlist is inactive', async ({ lifetime }) => {
		const observer = new PartInstancesForActivationObserver(cache, lifetime, onChanged)

		observer.setActivation(undefined)
		await sleep(AFTER_DEBOUNCE)

		expect(subscriptions).toHaveLength(0)
	})

	test('subscribes for the activation, and feeds the cache', async ({ lifetime }) => {
		const observer = new PartInstancesForActivationObserver(cache, lifetime, onChanged)

		observer.setActivation(ACTIVATION_A)
		await sleep(AFTER_DEBOUNCE)

		expect(subscriptions).toHaveLength(1)
		expect(subscriptions[0].activationId).toBe(ACTIVATION_A)

		subscriptions[0].publish(2)
		expect(cache.PartInstances.findFetch({})).toHaveLength(2)
		expect(onChanged).toHaveBeenCalled()
	})

	test('resubscribes when the activation changes, discarding the previous instances', async ({ lifetime }) => {
		const observer = new PartInstancesForActivationObserver(cache, lifetime, onChanged)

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
	})

	test('unsubscribes and clears when the playlist is deactivated', async ({ lifetime }) => {
		const observer = new PartInstancesForActivationObserver(cache, lifetime, onChanged)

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
	})

	test('ignores being told the same activation again', async ({ lifetime }) => {
		const observer = new PartInstancesForActivationObserver(cache, lifetime, onChanged)

		observer.setActivation(ACTIVATION_A)
		await sleep(AFTER_DEBOUNCE)
		observer.setActivation(ACTIVATION_A)
		await sleep(AFTER_DEBOUNCE)

		expect(subscriptions).toHaveLength(1)
		expect(subscriptions[0].signal.aborted).toBe(false)
	})

	test('stops its subscription when its signal aborts', async ({ lifetime }) => {
		const abort = createChildAbort(lifetime)
		const observer = new PartInstancesForActivationObserver(cache, abort.signal, onChanged)
		observer.setActivation(ACTIVATION_A)
		await sleep(AFTER_DEBOUNCE)

		abort.abort()

		expect(subscriptions[0].signal.aborted).toBe(true)
	})

	test('does not leak a subscription that completes after its signal aborted', async ({ lifetime }) => {
		pendingSubscribe = Promise.withResolvers<void>()
		const abort = createChildAbort(lifetime)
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

	test('does not subscribe at all if aborted before the debounce elapses', async ({ lifetime }) => {
		const abort = createChildAbort(lifetime)
		const observer = new PartInstancesForActivationObserver(cache, abort.signal, onChanged)

		observer.setActivation(ACTIVATION_A)
		abort.abort()
		await sleep(AFTER_DEBOUNCE)

		expect(subscriptions).toHaveLength(0)
	})
})
