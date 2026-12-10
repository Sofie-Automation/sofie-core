/**
 * Based on https://github.com/sindresorhus/p-debounce
 * With additional features:
 * - `cancelWaiting` method
 * - ensures only one execution in progress at a time
 */
import { runOnAbort } from '../../lib/observerLifetime'

export class PromiseDebounce<TResult = void, TArgs extends unknown[] = []> {
	readonly #fn: (...args: TArgs) => Promise<TResult>
	readonly #wait: number

	/** If an execution timeout has passed while  */
	#pendingArgs: TArgs | null = null
	#timeout: NodeJS.Timeout | undefined

	#isExecuting = false
	#waitingListeners: Listener<TResult>[] = []

	/** The lifetime of this debounce: once aborted, nothing more is scheduled or executed */
	readonly #signal: AbortSignal

	/**
	 * @param signal The lifetime of this debounce. Once it aborts, any waiting execution is cancelled
	 * and further calls are ignored, so callers do not have to guard or cancel by hand.
	 */
	constructor(fn: (...args: TArgs) => Promise<TResult>, wait: number, signal: AbortSignal) {
		this.#fn = fn
		this.#wait = wait
		this.#signal = signal

		runOnAbort(signal, () => {
			// Reject waiters with why the lifetime ended, rather than a bare 'Cancelled'
			this.cancelWaiting(signal.reason)
		})
	}

	/**
	 * Trigger an execution, and get the result.
	 * @returns A promise that resolves with the result of the function
	 */
	call = async (...args: TArgs): Promise<TResult> => {
		return new Promise<TResult>((resolve, reject) => {
			// Nothing will execute any more, so don't leave the caller waiting forever
			if (this.#signal.aborted) {
				// eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the same reason cancelWaiting rejects with
				reject(this.#signal.reason)
				return
			}

			const listener: Listener<TResult> = { resolve, reject }
			this.#waitingListeners.push(listener)

			// Trigger an execution
			this.trigger(...args)
		})
	}

	/**
	 * Trigger an execution, but don't report the result.
	 * Warning: If the function throws an error, that will not be logged or reported to the caller
	 */
	trigger = (...args: TArgs): void => {
		if (this.#signal.aborted) return

		// If an execution is 'imminent', don't do anything
		if (this.#pendingArgs) {
			this.#pendingArgs = args
			return
		}

		// Clear an existing timeout
		if (this.#timeout) clearTimeout(this.#timeout)

		// Start a new one
		this.#timeout = setTimeout(() => {
			this.#timeout = undefined

			this.executeFn(args)
		}, this.#wait)
	}

	private executeFn(args: TArgs): void {
		if (this.#signal.aborted) return

		// If an execution is still in progress, mark as pending and stop
		if (this.#isExecuting) {
			this.#pendingArgs = args
			return
		}

		// We have the clear to begin executing
		this.#isExecuting = true
		this.#pendingArgs = null

		// Collect up the listeners for this execution
		const listeners = this.#waitingListeners
		this.#waitingListeners = []

		Promise.resolve()
			.then(async () => {
				const result = await this.#fn(...args)
				for (const listener of listeners) {
					listener.resolve(result)
				}
			})
			.catch((error) => {
				for (const listener of listeners) {
					listener.reject(error)
				}
			})
			.finally(() => {
				this.#isExecuting = false

				// If there is a pending execution, run that soon
				if (this.#pendingArgs) {
					const args = this.#pendingArgs
					setTimeout(() => this.executeFn(args), 0)
				}
			})
	}

	/**
	 * Cancel any waiting execution, rejecting anyone awaiting it
	 * @param reason Why it was cancelled; defaults to a generic 'Cancelled' error
	 */
	cancelWaiting = (reason?: unknown): void => {
		this.#pendingArgs = null

		if (this.#timeout) {
			clearTimeout(this.#timeout)
			this.#timeout = undefined
		}

		// Inform any listeners
		if (this.#waitingListeners.length > 0) {
			const listeners = this.#waitingListeners
			this.#waitingListeners = []

			const rejectWith = reason ?? new Error('Cancelled')

			// Inform the listeners in the next tick
			setImmediate(() => {
				for (const listener of listeners) {
					listener.reject(rejectWith)
				}
			})
		}
	}
}

interface Listener<TResult> {
	resolve: (value: TResult) => void
	reject: (reason?: any) => void
}
