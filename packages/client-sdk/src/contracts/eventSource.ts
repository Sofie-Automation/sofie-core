import EventEmitter from 'eventemitter3'

/** Removes the listener it was returned for. Calling it more than once has no effect. */
export type Unsubscribe = () => void

/** Options for registering a listener. */
export interface ListenOptions {
	/**
	 * Removes the listener once the signal aborts.
	 * A signal that is already aborted registers nothing.
	 */
	signal?: AbortSignal
}

/**
 * Base for anything that emits typed events and hands out Unsubscribe functions.
 * Subclasses produce events through emit(); outside code can only listen.
 */
export abstract class EventSource<TEvents extends { [K in keyof TEvents]: unknown[] }> {
	private readonly emitter = new EventEmitter()

	/**
	 * Registers the listener and returns a function that removes this one registration again.
	 * Registering the same listener twice gives two registrations, each removed by its own function.
	 * With a signal, aborting it removes the registration as well.
	 */
	on<K extends keyof TEvents & string>(
		topic: K,
		listener: (...args: TEvents[K]) => void,
		options?: ListenOptions
	): Unsubscribe {
		const signal = options?.signal
		if (signal?.aborted) return () => undefined

		// eventemitter3's off() removes every copy of a function, so each registration gets its own wrapper.
		const wrapped = (...args: TEvents[K]) => listener(...args)
		this.emitter.on(topic, wrapped)
		if (this.emitter.listenerCount(topic) === 1) this.onFirstListener(topic)

		let active = true
		const unsubscribe = () => {
			if (!active) return
			active = false
			// A long-lived signal would otherwise keep a handler for every removed registration.
			signal?.removeEventListener('abort', unsubscribe)
			this.emitter.off(topic, wrapped)
			if (this.emitter.listenerCount(topic) === 0) this.onLastListener(topic)
		}
		signal?.addEventListener('abort', unsubscribe, { once: true })
		return unsubscribe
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
