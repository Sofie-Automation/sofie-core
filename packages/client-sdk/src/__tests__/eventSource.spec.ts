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
})
