---
slug: /client-sdk/options-and-types/piece-timing
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/timing/pieceTiming.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# PieceTiming

The timing of a piece, relative to the start of its part, and timers for how it is going. Durations in milliseconds.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-countdown"></a> `countdown` | [`Timer`](../classes/Timer.md) \| `null` | Time until the piece starts. It holds at `startMs` until its part is on air. Null once the piece has started. |
| <a id="property-durationms"></a> `durationMs?` | `number` | How long the piece plays. |
| <a id="property-played"></a> `played` | [`Timer`](../classes/Timer.md) \| `null` | How long the piece has played. It counts up, so it reads negative; once the piece has stopped, it holds at how long it ran. Null until the piece starts. |
| <a id="property-prerollms"></a> `prerollMs?` | `number` | How long the piece needs to prepare before it starts. |
| <a id="property-remaining"></a> `remaining` | [`Timer`](../classes/Timer.md) \| `null` | Time left until the piece ends. It holds at `durationMs` until the piece starts, and reads negative past its end. Null when the piece has no known end, such as an infinite. |
| <a id="property-startms"></a> `startMs?` | `number` | When the piece starts, from the start of the part. |
