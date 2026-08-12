import { describe, test, expect, vi } from 'vitest'
import { ProtectedString } from '@sofie-automation/corelib/dist/protectedString'
import {
	optimizedObserverCountSubscribers,
	ScheduleRerun,
	setUpOptimizedObserverInner,
	TriggerUpdate,
} from '../optimizedObserverBase'
import { CustomPublish, CustomPublishChanges } from '../publish'
import { runOnAbort } from '../../observerLifetime'
import { getCurrentTime, sleep } from '../../lib'

interface CustomPublishMockExt {
	stop: () => void
}

class CustomPublishMock<DBObj extends { _id: ProtectedString<any> }>
	implements CustomPublish<DBObj>, CustomPublishMockExt
{
	static create<DBObj extends { _id: ProtectedString<any> }>(): CustomPublish<DBObj> & CustomPublishMockExt {
		const mock = new CustomPublishMock<DBObj>()
		return mock as CustomPublish<DBObj> & CustomPublishMockExt
	}

	readonly #abort = new AbortController()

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

	onStop(callback: () => void): void {
		runOnAbort(this.signal, callback)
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
	test('setup observer with pair of subscribers', async () => {
		const receiver = CustomPublishMock.create<any>()
		const receiver2 = CustomPublishMock.create<any>()

		try {
			let triggerUpdate: TriggerUpdate<Record<string, never>> | undefined
			const setupObservers = vi.fn(async (_args, triggerUpdate0) => {
				triggerUpdate = triggerUpdate0
				return []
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

	test('remove the first subscribers while second joins', async () => {
		const receiver = CustomPublishMock.create<any>()
		const receiver2 = CustomPublishMock.create<any>()

		try {
			const setupObservers = vi.fn(async () => [])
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
		test('runs manipulateData again at the time asked for, and only then', async () => {
			const receiver = CustomPublishMock.create<any>()
			try {
				let runs = 0
				const manipulateData = vi.fn(
					async (_args, _state, _props, scheduleRerun: ScheduleRerun): Promise<ManipulateDataRes> => {
						runs++
						// only the first run asks to run again
						if (runs === 1) scheduleRerun(getCurrentTime() + 30)
						return [[], emptyChanges()]
					}
				)

				await setUpOptimizedObserverInner('rerun1', {}, async () => [], manipulateData, receiver, 0)
				expect(manipulateData).toHaveBeenCalledTimes(1)

				await sleep(10)
				expect(manipulateData).toHaveBeenCalledTimes(1)

				await sleep(60)
				expect(manipulateData).toHaveBeenCalledTimes(2)

				await sleep(60)
				expect(manipulateData).toHaveBeenCalledTimes(2)
			} finally {
				receiver.stop()
				await sleep(0)
			}
		})

		test('keeps the earliest time asked for within a run', async () => {
			const receiver = CustomPublishMock.create<any>()
			try {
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

				await setUpOptimizedObserverInner('rerun2', {}, async () => [], manipulateData, receiver, 0)

				await sleep(70)
				expect(manipulateData).toHaveBeenCalledTimes(2)
			} finally {
				receiver.stop()
				await sleep(0)
			}
		})

		test('does not run again when a run in between does not ask for it', async () => {
			const receiver = CustomPublishMock.create<any>()
			try {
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
						return []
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
			} finally {
				receiver.stop()
				await sleep(0)
			}
		})

		test('does not run again once the last subscriber has gone', async () => {
			const receiver = CustomPublishMock.create<any>()
			const manipulateData = vi.fn(
				async (_args, _state, _props, scheduleRerun: ScheduleRerun): Promise<ManipulateDataRes> => {
					scheduleRerun(getCurrentTime() + 50)
					return [[], emptyChanges()]
				}
			)

			await setUpOptimizedObserverInner('rerun4', {}, async () => [], manipulateData, receiver, 0)
			receiver.stop()
			await sleep(10)
			expect(optimizedObserverCountSubscribers('rerun4')).toBeNull()
			const runsWhenStopped = manipulateData.mock.calls.length

			await sleep(100)
			expect(manipulateData).toHaveBeenCalledTimes(runsWhenStopped)
		})
	})
})
