import type { Timer } from './timer.js'

/** The timing of a part: where it falls in the playout, its lengths, and timers for how it is going. Times are Unix timestamps and durations are in milliseconds. */
export interface PartTiming {
	/** Where the part starts in its segment. */
	startMs: number
	/** The rendered duration of the part. */
	durationMs: number
	/** When the part was planned to start playing. 0 until it was taken. */
	plannedStartedPlayback?: number
	/** When the part was reported to start playing. 0 until it did. */
	reportedStartedPlayback?: number
	/** How far into the part playback started, when it was taken from a point within it. */
	playOffsetMs?: number
	/** When the part was set as next. 0 until it was. */
	setAsNext?: number
	/** When the part was taken. 0 until it was. */
	take?: number
	/** The expected duration of the part, with its transition. 0 when it has none, or until Sofie has timed it. */
	expectedDurationMs: number
	/** The space the part takes in a rundown display, as if it were not playing. See `liveDisplayDuration` for the value on air. */
	displayDurationMs: number
	/** Whether the part is in the QuickLoop. */
	isInQuickLoop: boolean
	/** Whether the totals of the playlist and the rundown include the part. False for parts that are skipped when playing in order. */
	countsTowardsTiming: boolean
	/** Time until the part goes on air. Null when it will probably not play if the rundown plays in order. */
	countdown: Timer | null
	/** How long the part has played. It counts up, so it reads negative; once the part is done, it holds at the recorded duration. */
	played: Timer | null
	/** The duration of the part: as run once played, as planned before that, and growing while the part overruns. Reads negative, as `played`. */
	duration: Timer | null
	/** `displayDurationMs` while the part is on air, growing once it overruns. Reads negative, as `played`. */
	liveDisplayDuration: Timer | null
	/** The time left of the part on air: Sofie's On Air countdown, negative once it overruns. Null for a part that isn't on air, and for a moment after a take. */
	remaining: Timer | null
	/** Time until the clip of the part on air freezes on its last frame. Null when it doesn't freeze, and as `remaining`. */
	freezeCountdown: Timer | null
}
