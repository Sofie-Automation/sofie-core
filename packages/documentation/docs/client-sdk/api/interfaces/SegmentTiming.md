---
slug: /client-sdk/options-and-types/segment-timing
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/timing/segmentTiming.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# SegmentTiming

The timing of a segment: its planned length, and timers for how it is going. Durations in milliseconds.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-budgetdurationms"></a> `budgetDurationMs` | `number` | The time the segment is meant to take, its budget. 0 when it has none. |
| <a id="property-countdowntype"></a> `countdownType?` | [`SegmentCountdownType`](../enumerations/SegmentCountdownType.md) | What the countdown within the segment counts. Absent when unset, in which case Sofie counts the part's expected duration. |
| <a id="property-expecteddurationms"></a> `expectedDurationMs?` | `number` | The length of the content of the segment: the expected durations of its parts, without untimed, adlibbed and removed parts. Never the budget. Only known for the active playlist. |
| <a id="property-playedout"></a> `playedOut` | [`Timer`](../classes/Timer.md) \| `null` | How long the segment has played, without untimed parts. It counts up, so it reads negative. Null until Sofie has timed it. |
| <a id="property-remaining"></a> `remaining` | [`Timer`](../classes/Timer.md) \| `null` | The time left of the segment: its budget or the expected durations of its parts, minus what has played. Negative once overrun. Null until Sofie has timed it. |
