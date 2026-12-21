import type { ActivePlaylistTimingMode } from '@sofie-automation/live-status-gateway-api/dist'
import type { Timer } from './timer.js'

/** The timing of a playlist: its plan, as Unix timestamps and durations in milliseconds, and timers for how the show is going. */
export interface PlaylistTiming {
	/** How the playlist is timed: forward from a start, back from an end, by its duration, or not at all. */
	mode: ActivePlaylistTimingMode
	/** When the playlist started playing. */
	startedPlayback?: number
	/** When the playlist is planned to start. Only known for the active playlist. */
	expectedStart?: number
	/** How long the playlist is planned to take. */
	expectedDurationMs?: number
	/** When the playlist is planned to end. */
	expectedEnd?: number
	/** The time left to play. Null for a playlist that isn't active, and until Sofie has timed it. */
	remainingDuration: Timer | null
	/** When the playlist is now expected to end: read its `zeroTime`. Unlike `expectedEnd`, it includes the time already played. Null like `remainingDuration`. */
	estimatedEnd: Timer | null
	/** Time in hand: positive when ahead of schedule. Null like `remainingDuration`, and when there is no schedule to compare with. */
	timeInHand: Timer | null
}
