import { describe, expect, vi } from 'vitest'
import { ProtectedString } from '@sofie-automation/corelib/dist/protectedString'
import {
	optimizedObserverCountSubscribers,
	ScheduleRerun,
	setUpOptimizedObserverInner,
	TriggerUpdate,
} from '../optimizedObserverBase'
import { CustomPublish, CustomPublishChanges } from '../publish'
import { getCurrentTime, sleep } from '../../lib'
import { test } from '../../../__mocks__/helpers/testLifetime'
import { type AbortScope, createChildAbort } from '../../observerLifetime'

interface CustomPublishMockExt {
	stop: () => void
}

class CustomPublishMock<DBObj extends { _id: ProtectedString<any> }>
	implements CustomPublish<DBObj>, CustomPublishMockExt
{
	/** @param signal The lifetime of the test, which this subscriber cannot outlive */
	static create<DBObj extends { _id: ProtectedString<any> }>(
		signal: AbortSignal
	): CustomPublish<DBObj> & CustomPublishMockExt {
		const mock = new CustomPublishMock<DBObj>(signal)
		return mock as CustomPublish<DBObj> & CustomPublishMockExt
	}

	readonly #abort: AbortScope

	private constructor(signal: AbortSignal) {
		this.#abort = createChildAbort(signal)
	}

	get isReady(): boolean {
		return false
	}

	get signal(): AbortSignal {
		return this.#abort.signal
	}

	/** Ends this subscriber's lifetime, as unsubscribing would */
	stop = (): void => {
		this.#abort.abort()
	}

	init: CustomPublish<DBObj>['init'] = vi.fn()
	changed: CustomPublish<DBObj>['changed'] = vi.fn()
}

function emptyChanges<DBObj extends { _id: ProtectedString<any> }>(): CustomPublishChanges<DBObj> {
	return {
		added: [],
		changed: [],
		removed: [],
	}
}

type ManipulateDataRes = [any[], CustomPublishChanges<any>]

describe('optimizedObserver base', () => {
	test('setup observer with pair of subscribers', async ({ lifetime }) => {
		const receiver = CustomPublishMock.create<any>(lifetime)
		const receiver2 = CustomPublishMock.create<any>(lifetime)

		try {
			let triggerUpdate: TriggerUpdate<Record<string, never>> | undefined
			const setupObservers = vi.fn(async (_args, triggerUpdate0) => {
				triggerUpdate = triggerUpdate0
			})
			const manipulateData = vi.fn(async (): Promise<ManipulateDataRes> => [[], emptyChanges()])

			// Start off the first subscriber
			setUpOptimizedObserverInner('test2', {}, setupObservers, manipulateData, receiver, 0).catch(() => null)
			// This should be ready before anything async
			expect(optimizedObserverCountSubscribers('test2')).toBe(1)

			// At this point, it should have started on the async, but not gotten anywhere with it
			expect(setupObservers).toHaveBeenCalledTimes(1)
			expect(manipulateData).toHaveBeenCalledTimes(0)

			// Add the second subscriber
			await setUpOptimizedObserverInner('test2', {}, null as any, null as any, receiver2, 0).catch(() => null)

			// Let the async run
			await sleep(0)

			expect(optimizedObserverCountSubscribers('test2')).toBe(2)

			// Receiver was init, no changes
			expect(receiver.changed).toHaveBeenCalledTimes(0)
			expect(receiver.init).toHaveBeenCalledTimes(1)
			expect(receiver.init).toHaveBeenNthCalledWith(1, [])
			expect(receiver.stop).toBeTruthy()

			// Receiver was init, no changes
			expect(receiver2.changed).toHaveBeenCalledTimes(0)
			expect(receiver2.init).toHaveBeenCalledTimes(1)
			expect(receiver2.init).toHaveBeenNthCalledWith(1, [])
			expect(receiver2.stop).toBeTruthy()

			// provided methods were called correctly
			expect(setupObservers).toHaveBeenCalledTimes(1)
			expect(manipulateData).toHaveBeenCalledTimes(1)
			expect(typeof triggerUpdate).toBe('function')
		} finally {
			if (receiver.stop) receiver.stop()
			if (receiver2.stop) receiver2.stop()

			// Let the async run
			await sleep(0)
			expect(optimizedObserverCountSubscribers('test2')).toBeNull()
		}
	})

	test('remove the first subscribers while second joins', async ({ lifetime }) => {
		const receiver = CustomPublishMock.create<any>(lifetime)
		const receiver2 = CustomPublishMock.create<any>(lifetime)

		try {
			const setupObservers = vi.fn(async () => {})
			const manipulateData = vi.fn(async (): Promise<ManipulateDataRes> => [[], emptyChanges()])

			// Start off the first subscriber
			await setUpOptimizedObserverInner('test2', {}, setupObservers, manipulateData, receiver, 0)
			await setUpOptimizedObserverInner('test2', {}, null as any, null as any, receiver2, 0)
			expect(optimizedObserverCountSubscribers('test2')).toBe(2)

			expect(manipulateData).toHaveBeenCalledTimes(1)
			const manualPromise = Promise.withResolvers<ManipulateDataRes>()
			manipulateData.mockImplementationOnce(async () => manualPromise.promise)

			// Let the async run
			await sleep(0)

			// At this point, the second manipulateData() call, is waiting on our manualPromise
			expect(manipulateData).toHaveBeenCalledTimes(2)

			// Check the receiver calls
			expect(receiver.changed).toHaveBeenCalledTimes(0)
			expect(receiver.init).toHaveBeenCalledTimes(1)
			expect(receiver2.changed).toHaveBeenCalledTimes(0)
			expect(receiver2.init).toHaveBeenCalledTimes(0)

			// Now lets remove our first subscriber
			receiver.stop!()
			await sleep(0)

			expect(optimizedObserverCountSubscribers('test2')).toBe(1)

			// Lets unblock
			manualPromise.resolve([[], emptyChanges()])
			await sleep(0)

			// Check the receiver calls
			expect(receiver.changed).toHaveBeenCalledTimes(0)
			expect(receiver.init).toHaveBeenCalledTimes(1)
			expect(receiver2.changed).toHaveBeenCalledTimes(0)
			expect(receiver2.init).toHaveBeenCalledTimes(1)
		} finally {
			if (receiver.stop) receiver.stop()
			if (receiver2.stop) receiver2.stop()

			// Let the async run
			await sleep(0)
		}
	})

	describe('scheduleRerun', () => {
		test('runs manipulateData again at the time asked for, and only then', async ({ lifetime }) => {
			const receiver = CustomPublishMock.create<any>(lifetime)
			let runs = 0
			const manipulateData = vi.fn(
				async (_args, _state, _props, scheduleRerun: ScheduleRerun): Promise<ManipulateDataRes> => {
					runs++
					// only the first run asks to run again
					if (runs === 1) scheduleRerun(getCurrentTime() + 30)
					return [[], emptyChanges()]
				}
			)

			await setUpOptimizedObserverInner('rerun1', {}, async () => undefined, manipulateData, receiver, 0)
			expect(manipulateData).toHaveBeenCalledTimes(1)

			await sleep(10)
			expect(manipulateData).toHaveBeenCalledTimes(1)

			await sleep(60)
			expect(manipulateData).toHaveBeenCalledTimes(2)

			await sleep(60)
			expect(manipulateData).toHaveBeenCalledTimes(2)
		})

		test('keeps the earliest time asked for within a run', async ({ lifetime }) => {
			const receiver = CustomPublishMock.create<any>(lifetime)
			let runs = 0
			const manipulateData = vi.fn(
				async (_args, _state, _props, scheduleRerun: ScheduleRerun): Promise<ManipulateDataRes> => {
					runs++
					if (runs === 1) {
						scheduleRerun(getCurrentTime() + 30)
						scheduleRerun(getCurrentTime() + 1000)
					}
					return [[], emptyChanges()]
				}
			)

			await setUpOptimizedObserverInner('rerun2', {}, async () => undefined, manipulateData, receiver, 0)

			await sleep(70)
			expect(manipulateData).toHaveBeenCalledTimes(2)
		})

		test('does not run again when a run in between does not ask for it', async ({ lifetime }) => {
			const receiver = CustomPublishMock.create<any>(lifetime)
			let triggerUpdate: TriggerUpdate<Record<string, never>> | undefined
			let runs = 0
			const manipulateData = vi.fn(
				async (_args, _state, _props, scheduleRerun: ScheduleRerun): Promise<ManipulateDataRes> => {
					runs++
					if (runs === 1) scheduleRerun(getCurrentTime() + 50)
					return [[], emptyChanges()]
				}
			)

			await setUpOptimizedObserverInner(
				'rerun3',
				{},
				async (_args, triggerUpdate0) => {
					triggerUpdate = triggerUpdate0
				},
				manipulateData,
				receiver,
				0
			)

			// the data changes before the time asked for
			triggerUpdate!({})
			await sleep(10)
			expect(manipulateData).toHaveBeenCalledTimes(2)

			await sleep(100)
			expect(manipulateData).toHaveBeenCalledTimes(2)
		})

		test('does not run again once the last subscriber has gone', async ({ lifetime }) => {
			const receiver = CustomPublishMock.create<any>(lifetime)
			const manipulateData = vi.fn(
				async (_args, _state, _props, scheduleRerun: ScheduleRerun): Promise<ManipulateDataRes> => {
					scheduleRerun(getCurrentTime() + 50)
					return [[], emptyChanges()]
				}
			)

			await setUpOptimizedObserverInner('rerun4', {}, async () => undefined, manipulateData, receiver, 0)
			receiver.stop()
			await sleep(10)
			expect(optimizedObserverCountSubscribers('rerun4')).toBeNull()
			const runsWhenStopped = manipulateData.mock.calls.length

			await sleep(100)
			expect(manipulateData).toHaveBeenCalledTimes(runsWhenStopped)
		})
	})
})
