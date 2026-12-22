import { describe, it, expect, vi } from 'vitest'
import { EventSource } from '#client-sdk/contracts/eventSource.js'

type Events = { tick: [number] }

class TestSource extends EventSource<Events> {
	first = vi.fn()
	last = vi.fn()

	protected override onFirstListener(topic: string): void {
		this.first(topic)
	}

	protected override onLastListener(topic: string): void {
		this.last(topic)
	}

	send(value: number): void {
		this.emit('tick', value)
	}
}

describe('EventSource', () => {
	it('calls the first and last listener hooks once', () => {
		const source = new TestSource()
		const stopA = source.on('tick', () => undefined)
		const stopB = source.on('tick', () => undefined)

		expect(source.first).toHaveBeenCalledTimes(1)

		stopA()
		expect(source.last).not.toHaveBeenCalled()
		stopB()
		expect(source.last).toHaveBeenCalledWith('tick')
	})

	it('removes only its own registration of a listener added twice', () => {
		const source = new TestSource()
		const listener = vi.fn()
		const stop = source.on('tick', listener)
		source.on('tick', listener)

		stop()
		stop()
		source.send(1)

		expect(listener).toHaveBeenCalledTimes(1)
		expect(source.last).not.toHaveBeenCalled()
	})

	describe('with a signal', () => {
		it('removes the listener once the signal aborts', () => {
			const source = new TestSource()
			const controller = new AbortController()
			const listener = vi.fn()
			source.on('tick', listener, { signal: controller.signal })

			controller.abort()
			source.send(1)

			expect(listener).not.toHaveBeenCalled()
			expect(source.last).toHaveBeenCalledWith('tick')
		})

		it('registers nothing for a signal that is already aborted', () => {
			const source = new TestSource()
			const listener = vi.fn()
			const stop = source.on('tick', listener, { signal: AbortSignal.abort() })

			source.send(1)
			stop()

			expect(listener).not.toHaveBeenCalled()
			expect(source.first).not.toHaveBeenCalled()
			expect(source.last).not.toHaveBeenCalled()
		})

		it('detaches from the signal when removed by hand', () => {
			const source = new TestSource()
			const controller = new AbortController()
			const removeEventListener = vi.spyOn(controller.signal, 'removeEventListener')
			const stop = source.on('tick', () => undefined, { signal: controller.signal })

			stop()
			controller.abort()

			expect(removeEventListener).toHaveBeenCalledWith('abort', expect.any(Function))
			expect(source.last).toHaveBeenCalledTimes(1)
		})

		it('removes only the registration it was given for', () => {
			const source = new TestSource()
			const controller = new AbortController()
			const listener = vi.fn()
			source.on('tick', listener, { signal: controller.signal })
			source.on('tick', listener)

			controller.abort()
			source.send(1)

			expect(listener).toHaveBeenCalledTimes(1)
			expect(source.last).not.toHaveBeenCalled()
		})
	})
})
