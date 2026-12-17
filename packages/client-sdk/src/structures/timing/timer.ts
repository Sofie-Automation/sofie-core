import type { TimerStatePaused, TimerStateRunning } from '@sofie-automation/live-status-gateway-api/dist'

/** A timer as Sofie sends it: running towards a zero time, or paused at a duration. */
export type TimerState = TimerStateRunning | TimerStatePaused

/**
 * A timer from Sofie, read against the local clock.
 * Sofie only sends a new state when the timer changes course, so its value moves with time on its own.
 */
export class Timer {
	/** Whether Sofie sent the timer paused. A paused timer with a `resumesAt` in the past runs again: see `isRunning`. */
	public readonly paused: boolean
	/** When a running timer stops and holds its value, as a unix time in milliseconds, if that is known in advance. */
	public readonly pauseTime: number | null
	/** When a paused timer starts to run, as a unix time in milliseconds, if that is known in advance. */
	public readonly resumesAt: number | null

	private readonly sentZeroTime: number | undefined
	private readonly sentDuration: number

	/**
	 * A timer for the state Sofie sent, or null when it sent none.
	 * @param state - The timer state, if any
	 */
	static from(state: TimerState | null | undefined): Timer | null {
		return state ? new Timer(state) : null
	}

	/**
	 * Wraps a timer state as Sofie sends it.
	 * @param state - The timer state
	 */
	constructor(state: TimerState) {
		this.paused = state.paused
		this.pauseTime = state.pauseTime ?? null
		this.resumesAt = state.resumesAt ?? null
		this.sentZeroTime = 'zeroTime' in state ? state.zeroTime : undefined
		this.sentDuration = 'duration' in state ? state.duration : 0
	}

	/** The value of the timer now, in milliseconds. For a countdown, the time left: negative once it has passed zero. */
	get value(): number {
		return this.valueAt(Date.now())
	}

	/** When the timer reaches zero, as a unix time in milliseconds. While the timer holds, that moves with time. */
	get zeroTime(): number {
		return this.zeroTimeAt(Date.now())
	}

	/** Whether the timer counts now, rather than holding its value. */
	get isRunning(): boolean {
		return this.isRunningAt(Date.now())
	}

	/**
	 * The value of the timer at the given time, in milliseconds. See `value`.
	 * @param now - The time to read it at, as a unix time in milliseconds
	 */
	valueAt(now: number): number {
		if (this.sentZeroTime !== undefined) {
			const stoppedAt = this.pauseTime !== null && now >= this.pauseTime ? this.pauseTime : now
			return this.sentZeroTime - stoppedAt
		}
		if (this.resumesAt !== null && now >= this.resumesAt) return this.sentDuration - (now - this.resumesAt)
		return this.sentDuration
	}

	/**
	 * When the timer reaches zero, seen at the given time. See `zeroTime`.
	 * @param now - The time to read it at, as a unix time in milliseconds
	 */
	zeroTimeAt(now: number): number {
		return now + this.valueAt(now)
	}

	/** The state as Sofie sent it, for JSON.stringify: Timer.from turns it back into a timer. */
	toJSON(): TimerState {
		const { paused, pauseTime, resumesAt } = this
		if (this.sentZeroTime !== undefined) return { paused, zeroTime: this.sentZeroTime, pauseTime, resumesAt }
		return { paused, duration: this.sentDuration, pauseTime, resumesAt }
	}

	/**
	 * Whether the timer counts at the given time. See `isRunning`.
	 * @param now - The time to read it at, as a unix time in milliseconds
	 */
	isRunningAt(now: number): boolean {
		if (this.sentZeroTime !== undefined) return this.pauseTime === null || now < this.pauseTime
		return this.resumesAt !== null && now >= this.resumesAt
	}
}
