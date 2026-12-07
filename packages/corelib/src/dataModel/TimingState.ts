import type { CountdownType, PlaylistTimingType } from '@sofie-automation/blueprints-integration'
import { type ProtectedString, protectString } from '../protectedString.js'
import type { PartId, PartInstanceId, RundownPlaylistId, SegmentId } from './Ids.js'
import { type TimerState, offsetTimerState } from './TimerState.js'

export type TimingStateDocId = ProtectedString<'TimingStateDoc'>

/**
 * A document published by the `playlistTimingState` publication, which carries the timing state of
 * everything within a RundownPlaylist.
 *
 * Every timing value that moves with the clock is expressed as a `TimerState` — a piecewise-linear
 * function of wall-clock time — so that consumers can evaluate the current value locally (via
 * `timerStateToDuration` / `timerStateToZeroTime`) and the server only needs to publish updates when
 * playout or ingest state changes, never on a clock tick. A length that never moves with the clock is
 * a plain number of milliseconds instead: it changes only when the document is republished.
 *
 * This is a discriminated union, keyed on `type`, with one document per "area": the playlist, each
 * segment and each part. Consumers must narrow on `type` (e.g. with `isPlaylistTimingStateDoc`)
 * rather than assuming a shape, and must include `type` in any projection they use.
 */
export type TimingStateDoc = PlaylistTimingStateDoc | SegmentTimingStateDoc | PartTimingStateDoc

/**
 * Playlist-level timing values: the timers shown in the rundown header.
 */
export interface PlaylistTimingStateDoc {
	_id: TimingStateDocId
	type: 'playlist'
	playlistId: RundownPlaylistId

	/** Which timing mode the playlist is in (None/ForwardTime/BackTime/Duration) */
	timingType: PlaylistTimingType

	/**
	 * Planned start of the playlist.
	 * zeroTime read = the planned start timestamp ("Plan. Start"),
	 * duration read = countdown until the planned start ("Start In").
	 * Omitted if the playlist has no (derivable) planned start.
	 */
	plannedStart?: TimerState

	/**
	 * Planned end of the playlist.
	 * zeroTime read = the planned end timestamp ("Plan. End").
	 * Omitted if the playlist has no (derivable) planned end.
	 */
	plannedEnd?: TimerState

	/**
	 * Planned duration of the playlist ("Plan. Dur"), in milliseconds, as set in the playlist's timing.
	 * Omitted if the playlist has no planned duration.
	 */
	plannedDuration?: number

	/**
	 * How long the playlist's segments are meant to take, in milliseconds: each segment's budget
	 * duration, or the length of its timed parts when it has none. Unlike `plannedDuration` it comes
	 * from the rundown rather than the playlist's timing, so it is there for an untimed playlist too.
	 */
	targetDuration?: number

	/**
	 * Actual start of playback (only present while the playlist is active, matching the header behavior).
	 * zeroTime read = the startedPlayback timestamp ("Started").
	 */
	startedPlayback?: TimerState

	/**
	 * Remaining content duration of the playlist.
	 * duration read = time remaining ("Rem. Dur").
	 * pauseTime = the expected end of the on-air part: once the on-air part overruns,
	 * the remaining duration freezes (the equivalent of the old client-side `max(0, …)` clamp).
	 */
	remainingDuration?: TimerState

	/**
	 * Estimated end of the playlist.
	 * zeroTime read = the projected end timestamp ("Est. End").
	 * While the on-air part is overrunning (past pauseTime) the estimate pushes 1:1 with time.
	 * Kept separate from remainingDuration: before playback with a future planned start,
	 * the estimated end is fixed while the remaining duration is also fixed — a single state
	 * cannot express both a constant timestamp and a constant duration at once.
	 */
	estimatedEnd?: TimerState

	/**
	 * The on-air PartInstance, if any. Consumers that render a specific part should compare this
	 * before using the on-air timers below, so that they never show another part's numbers.
	 */
	currentPartInstanceId?: PartInstanceId
	/** The on-air Segment, if any. Same purpose, for segment-scoped consumers. */
	currentSegmentId?: SegmentId

	/**
	 * Time left of the on-air part ("On Air").
	 * duration read = time remaining, going negative once the part overruns - it is deliberately
	 * not clamped, because overrunning is what the display highlights.
	 * Holds at the part's full duration until the part actually starts (`resumesAt`), which is the
	 * window after a take in a multi-gateway studio.
	 */
	remainingOnCurrentPart?: TimerState

	/**
	 * Time until the clip of the on-air Part freezes on its last frame ("Freeze"), on the Presenter and Director
	 * screens. zeroTime read = the moment it freezes. Holds at 0 once it has frozen.
	 * Absent when the on-air Part has no clip that freezes: a clip that ends with the Part, within 0.5 s, does not.
	 * Also absent until the Part's start is known.
	 */
	freezeCountdown?: TimerState
	/**
	 * Time left of the on-air segment's budget ("Seg. Budg.").
	 * Omitted unless the on-air segment uses `CountdownType.SEGMENT_BUDGET_DURATION` - consumers
	 * hide the display when it is absent.
	 */
	remainingBudgetOnCurrentSegment?: TimerState

	/** Whether the on-air Part will auto-next out of itself */
	currentPartWillAutoNext: boolean

	/**
	 * The timer that every Part's countdown is a shift of. It has no meaning of its own, and no display
	 * shows it. A Part's countdown is
	 *   offsetTimerState(playlist.partCountdownBase, part.countdownOffset)
	 * using `offsetTimerState` from TimerState.ts, unless the Part has a `countdown` of its own, and a Part
	 * without a `countdownOffset` has no countdown. `getPartCountdown` does this.
	 */
	partCountdownBase: TimerState

	/**
	 * Schedule balance ("Over"/"Under").
	 * duration read = the time in hand: positive = under (ahead of schedule), negative = over.
	 * The UI's over-positive diff is therefore `-timerStateToDuration(overUnder, now)`.
	 *
	 * The balance holds steady while the playlist is on schedule and burns down 1:1 once it starts
	 * pushing, so `resumesAt` is the moment it starts being consumed.
	 *
	 * Omitted when not meaningful (an untimed playlist with no expected duration that has never
	 * been played) — consumers should hide the Over/Under display in that case.
	 */
	overUnder?: TimerState
}

/**
 * Timing values for a single Segment: what the segment duration displays show.
 */
export interface SegmentTimingStateDoc {
	_id: TimingStateDocId
	type: 'segment'
	playlistId: RundownPlaylistId
	segmentId: SegmentId

	/** Which countdown this segment uses. Consumers need it for the hard-floor display rule. */
	countdownType: CountdownType

	/**
	 * How long the segment is meant to take: its budget duration, or the length of its parts when it
	 * has no budget, in milliseconds. This is the segment length to show, and what `remaining` counts
	 * down from.
	 */
	targetDuration?: number
	/**
	 * The length of the segment's content, in milliseconds: the sum of the `expectedDuration`s of the
	 * Parts that count towards it. Unlike `targetDuration`, it is never the budget duration, so use it
	 * to compare the content with the budget.
	 */
	expectedDuration?: number
	/**
	 * How much of the segment has played out. duration read = the elapsed time, counting up as a
	 * negative value while the segment is on air (the usual count-up convention).
	 */
	playedOut?: TimerState
	/**
	 * What is left of the segment. duration read = time remaining, going negative once over.
	 * For a budgeted segment this is the budget countdown; otherwise target minus played out.
	 */
	remaining?: TimerState
}

/**
 * Timing values for a single Part.
 *
 * The static fields here are the *resolved* durations - the whole cascade of fallbacks (recorded
 * duration, expected duration with transition, the Part's share of its display-duration group, the
 * Studio default) has already been applied. A consumer takes the number it wants and needs to know
 * none of that.
 */
export interface PartTimingStateDoc {
	_id: TimingStateDocId
	type: 'part'
	playlistId: RundownPlaylistId
	segmentId: SegmentId
	partId: PartId
	/**
	 * The PartInstance this describes, when there is one. Absent for Parts that have not been played.
	 * Note that most timing values are keyed by PartInstance where one exists and by Part otherwise,
	 * which is why both ids are carried here.
	 */
	partInstanceId?: PartInstanceId

	/**
	 * Position in the playout order, counting from 0.
	 * Documents have no inherent order, and several displays need "the parts in order" or "the first
	 * part", so this carries the order that the publication resolved them in.
	 */
	rank: number

	/** Whether the Part is inside the QuickLoop */
	isInQuickLoop: boolean

	/**
	 * Whether this Part contributes to the playlist and rundown totals. False for Parts that will be
	 * skipped if the rundown is played in order, unless the playlist allows out-of-order timing.
	 */
	countsTowardsTiming: boolean

	/**
	 * The Part's expected duration, resolved, in milliseconds.
	 *
	 * Not every Part's expected duration counts towards its segment's: use the segment's
	 * `expectedDuration` rather than adding these up.
	 */
	expectedDuration?: number

	/**
	 * How long the Part occupies in the rundown display, resolved, as if it were not playing, in
	 * milliseconds. See `liveDisplayDuration` for the on-air value, and `shrinkingDisplayDuration` for
	 * the value of a Part that gives up display duration to the on-air Part.
	 */
	displayDuration?: number

	/**
	 * Where this Part's countdown is against the playlist document's `partCountdownBase`, in ms. The
	 * number alone has no meaning; the countdown until this Part goes on air is
	 *   offsetTimerState(playlist.partCountdownBase, part.countdownOffset)
	 * using `offsetTimerState` from TimerState.ts. Its duration read is the time until the Part starts,
	 * holding at the Part's own wait once the on-air Part has overrun (the countdown cannot go below
	 * the waits that still have to happen).
	 *
	 * Absent when the Part will probably not be played out if the rundown is played in order - which
	 * is what the displays use to decide not to show a countdown at all.
	 */
	countdownOffset?: number

	/**
	 * The countdown until this Part goes on air, when it is not `partCountdownBase` shifted by
	 * `countdownOffset`. Use `getPartCountdown` rather than reading this directly.
	 *
	 * While the on-air Part overruns in a display-duration group, the later members of the group give up
	 * display duration, one after the other, so the countdowns of the Parts after them keep running.
	 * `partCountdownBase` keeps running for as long as all of them give up time. A Part before some of
	 * them stops sooner, and this is its countdown. Like every timer here, it describes its next change
	 * only, and the publication sends a new one before the change after that.
	 */
	countdown?: TimerState

	/**
	 * How much of this Part has played.
	 * duration read = the elapsed time as a *negative* value, per the count-up convention also used
	 * by the Segment document's `playedOut` - a TimerState's duration read can hold or fall, never
	 * rise, so a quantity that grows is published as one that falls. Free-running while the Part is
	 * on air, frozen at the recorded duration once it is done.
	 */
	played?: TimerState

	/**
	 * The Part's duration: as-run once it has played, as-planned before that, and growing past the
	 * planned value while the Part is on air and overrunning.
	 * duration read = *negative*, per the count-up convention described on `played`.
	 */
	duration?: TimerState

	/**
	 * `displayDuration` while the Part is on air: it grows once the Part passes its planned end, so
	 * that an overrunning Part keeps taking up more room rather than being drawn as finished.
	 * Only differs from `displayDuration` for the on-air Part.
	 * duration read = *negative*, per the count-up convention described on `played`.
	 */
	liveDisplayDuration?: TimerState

	/**
	 * The display duration while it shrinks: for a later member of the on-air Part's display-duration
	 * group, which gives up display duration while the on-air Part overruns. Absent for every other Part.
	 * When present, use it instead of `liveDisplayDuration`.
	 * duration read = the display duration, *positive*, unlike `liveDisplayDuration`.
	 */
	shrinkingDisplayDuration?: TimerState
}

/**
 * The countdown until a Part goes on air, from the Part's document and the playlist's.
 * Undefined when the Part has no countdown, or when the countdown needs the playlist document and there is none.
 */
export function getPartCountdown(
	playlist: Pick<PlaylistTimingStateDoc, 'partCountdownBase'> | undefined,
	part: Pick<PartTimingStateDoc, 'countdownOffset' | 'countdown'>
): TimerState | undefined {
	if (part.countdownOffset === undefined) return undefined
	if (part.countdown) return part.countdown
	if (!playlist) return undefined
	return offsetTimerState(playlist.partCountdownBase, part.countdownOffset)
}

export function getPlaylistTimingStateDocId(playlistId: RundownPlaylistId): TimingStateDocId {
	return protectString(`playlistTiming_${playlistId}`)
}

export function getSegmentTimingStateDocId(segmentId: SegmentId): TimingStateDocId {
	return protectString(`segmentTiming_${segmentId}`)
}

/**
 * Keyed on the PartId rather than the PartInstanceId, so that a Part keeps one document across
 * takes and resets, and consumers that only know the Part (which is most of them) can find it.
 */
export function getPartTimingStateDocId(partId: PartId): TimingStateDocId {
	return protectString(`partTiming_${partId}`)
}

/**
 * Narrow a published timing state document to the playlist-level one.
 * Note that `type` must be present on the document, so include it in any projection.
 */
export function isPlaylistTimingStateDoc(doc: Pick<TimingStateDoc, 'type'>): doc is PlaylistTimingStateDoc {
	return doc.type === 'playlist'
}

/**
 * Narrow a published timing state document to a segment-level one.
 * Note that `type` must be present on the document, so include it in any projection.
 */
export function isSegmentTimingStateDoc(doc: Pick<TimingStateDoc, 'type'>): doc is SegmentTimingStateDoc {
	return doc.type === 'segment'
}

/**
 * Narrow a published timing state document to a part-level one.
 * Note that `type` must be present on the document, so include it in any projection.
 */
export function isPartTimingStateDoc(doc: Pick<TimingStateDoc, 'type'>): doc is PartTimingStateDoc {
	return doc.type === 'part'
}
