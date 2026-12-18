---
slug: /client-sdk/options-and-types/part-timing
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/timing/partTiming.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# PartTiming

The timing of a part: where it falls in the playout, its lengths, and timers for how it is going. Times are Unix timestamps and durations are in milliseconds.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-countdown"></a> `countdown` | [`Timer`](../classes/Timer.md) \| `null` | Time until the part goes on air. Null when it will probably not play if the rundown plays in order. |
| <a id="property-countstowardstiming"></a> `countsTowardsTiming` | `boolean` | Whether the totals of the playlist and the rundown include the part. False for parts that are skipped when playing in order. |
| <a id="property-displaydurationms"></a> `displayDurationMs` | `number` | The space the part takes in a rundown display, as if it were not playing. See `liveDisplayDuration` for the value on air. |
| <a id="property-duration"></a> `duration` | [`Timer`](../classes/Timer.md) \| `null` | The duration of the part: as run once played, as planned before that, and growing while the part overruns. Reads negative, as `played`. |
| <a id="property-durationms"></a> `durationMs` | `number` | The rendered duration of the part. |
| <a id="property-expecteddurationms"></a> `expectedDurationMs` | `number` | The expected duration of the part, with its transition. 0 when it has none, or until Sofie has timed it. |
| <a id="property-freezecountdown"></a> `freezeCountdown` | [`Timer`](../classes/Timer.md) \| `null` | Time until the clip of the part on air freezes on its last frame. Null when it doesn't freeze, and as `remaining`. |
| <a id="property-isinquickloop"></a> `isInQuickLoop` | `boolean` | Whether the part is in the QuickLoop. |
| <a id="property-livedisplayduration"></a> `liveDisplayDuration` | [`Timer`](../classes/Timer.md) \| `null` | `displayDurationMs` while the part is on air, growing once it overruns. Reads negative, as `played`. |
| <a id="property-plannedstartedplayback"></a> `plannedStartedPlayback?` | `number` | When the part was planned to start playing. 0 until it was taken. |
| <a id="property-played"></a> `played` | [`Timer`](../classes/Timer.md) \| `null` | How long the part has played. It counts up, so it reads negative; once the part is done, it holds at the recorded duration. |
| <a id="property-playoffsetms"></a> `playOffsetMs?` | `number` | How far into the part playback started, when it was taken from a point within it. |
| <a id="property-remaining"></a> `remaining` | [`Timer`](../classes/Timer.md) \| `null` | The time left of the part on air: Sofie's On Air countdown, negative once it overruns. Null for a part that isn't on air, and for a moment after a take. |
| <a id="property-reportedstartedplayback"></a> `reportedStartedPlayback?` | `number` | When the part was reported to start playing. 0 until it did. |
| <a id="property-setasnext"></a> `setAsNext?` | `number` | When the part was set as next. 0 until it was. |
| <a id="property-startms"></a> `startMs` | `number` | Where the part starts in its segment. |
| <a id="property-take"></a> `take?` | `number` | When the part was taken. 0 until it was. |
