import type { SegmentCountdownType } from '@sofie-automation/live-status-gateway-api/dist'
import type { Timer } from './timer.js'

/** The timing of a segment: its planned length, and timers for how it is going. Durations in milliseconds. */
export interface SegmentTiming {
	/** The time the segment is meant to take, its budget. 0 when it has none. */
	budgetDurationMs: number
	/** The length of the content of the segment: the expected durations of its parts, without untimed, adlibbed and removed parts. Never the budget. Only known for the active playlist. */
	expectedDurationMs?: number
	/** What the countdown within the segment counts. Absent when unset, in which case Sofie counts the part's expected duration. */
	countdownType?: SegmentCountdownType
	/** How long the segment has played, without untimed parts. It counts up, so it reads negative. Null until Sofie has timed it. */
	playedOut: Timer | null
	/** The time left of the segment: its budget or the expected durations of its parts, minus what has played. Negative once overrun. Null until Sofie has timed it. */
	remaining: Timer | null
}
