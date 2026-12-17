import type { Timer } from './timer.js'

/** The timing of a piece, relative to the start of its part, and timers for how it is going. Durations in milliseconds. */
export interface PieceTiming {
	/** When the piece starts, from the start of the part. */
	startMs?: number
	/** How long the piece plays. */
	durationMs?: number
	/** How long the piece needs to prepare before it starts. */
	prerollMs?: number
	/** Time until the piece starts. It holds at `startMs` until its part is on air. Null once the piece has started. */
	countdown: Timer | null
	/** How long the piece has played. It counts up, so it reads negative; once the piece has stopped, it holds at how long it ran. Null until the piece starts. */
	played: Timer | null
	/** Time left until the piece ends. It holds at `durationMs` until the piece starts, and reads negative past its end. Null when the piece has no known end, such as an infinite. */
	remaining: Timer | null
}
