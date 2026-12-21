---
slug: /client-sdk/options-and-types/playlist-timing
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/timing/playlistTiming.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# PlaylistTiming

The timing of a playlist: its plan, as Unix timestamps and durations in milliseconds, and timers for how the show is going.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-estimatedend"></a> `estimatedEnd` | [`Timer`](../classes/Timer.md) \| `null` | When the playlist is now expected to end: read its `zeroTime`. Unlike `expectedEnd`, it includes the time already played. Null like `remainingDuration`. |
| <a id="property-expecteddurationms"></a> `expectedDurationMs?` | `number` | How long the playlist is planned to take. |
| <a id="property-expectedend"></a> `expectedEnd?` | `number` | When the playlist is planned to end. |
| <a id="property-expectedstart"></a> `expectedStart?` | `number` | When the playlist is planned to start. Only known for the active playlist. |
| <a id="property-mode"></a> `mode` | [`ActivePlaylistTimingMode`](../enumerations/ActivePlaylistTimingMode.md) | How the playlist is timed: forward from a start, back from an end, by its duration, or not at all. |
| <a id="property-remainingduration"></a> `remainingDuration` | [`Timer`](../classes/Timer.md) \| `null` | The time left to play. Null for a playlist that isn't active, and until Sofie has timed it. |
| <a id="property-startedplayback"></a> `startedPlayback?` | `number` | When the playlist started playing. |
| <a id="property-timeinhand"></a> `timeInHand` | [`Timer`](../classes/Timer.md) \| `null` | Time in hand: positive when ahead of schedule. Null like `remainingDuration`, and when there is no schedule to compare with. |
