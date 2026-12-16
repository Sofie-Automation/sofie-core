import EventEmitter from 'eventemitter3'

/** Removes the listener it was returned for. Calling it more than once has no effect. */
export type Unsubscribe = () => void

/**
 * Base for anything that emits typed events and hands out Unsubscribe functions.
 * Subclasses produce events through emit(); outside code can only listen.
 */
export abstract class EventSource<TEvents extends { [K in keyof TEvents]: unknown[] }> {
	private readonly emitter = new EventEmitter()

	/**
	 * Registers the listener and returns a function that removes this one registration again.
	 * Registering the same listener twice gives two registrations, each removed by its own function.
	 */
	on<K extends keyof TEvents & string>(topic: K, listener: (...args: TEvents[K]) => void): Unsubscribe {
		// eventemitter3's off() removes every copy of a function, so each registration gets its own wrapper.
		const wrapped = (...args: TEvents[K]) => listener(...args)
		this.emitter.on(topic, wrapped)
		if (this.emitter.listenerCount(topic) === 1) this.onFirstListener(topic)

		let active = true
		return () => {
			if (!active) return
			active = false
			this.emitter.off(topic, wrapped)
			if (this.emitter.listenerCount(topic) === 0) this.onLastListener(topic)
		}
	}

	/** Called when a topic gets its first listener. */
	protected onFirstListener(_topic: keyof TEvents & string): void {
		// Nothing by default.
	}

	/** Called when the last listener of a topic is removed. */
	protected onLastListener(_topic: keyof TEvents & string): void {
		// Nothing by default.
	}

	protected emit<K extends keyof TEvents & string>(topic: K, ...args: TEvents[K]): void {
		this.emitter.emit(topic, ...args)
	}
}
