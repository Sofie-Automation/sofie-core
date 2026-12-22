---
slug: /client-sdk/snapshots/t-timer-json
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/tTimer.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# TTimerJSON

A t-timer in a snapshot, in its playlist's `tTimers`. Its playlist and its anchor part are given by id.

## Extends

- [`Serialized`](../index.md#serialized)\<[`TTimerData`](TTimerData.md)\>

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-anchorpartid"></a> `anchorPartId?` | `string` \| `null` | The ID of the target Part that this timer is counting towards (the "timing anchor"). Optional - null if no anchor is set. |
| <a id="property-configured"></a> `configured` | `boolean` | Whether the timer has been configured (mode and state are not null) |
| <a id="property-id"></a> `id` | `string` | Unique id of the t-timer. |
| <a id="property-index"></a> `index` | `TTimerIndex` | Timer index (1-3). The playlist always has 3 T-timer slots. |
| <a id="property-label"></a> `label` | `string` | User-defined label for the timer |
| <a id="property-mode"></a> `mode` | \| \{ `type`: `"countdown"`; `duration`: `number`; `stopAtZero`: `boolean`; \} \| \{ `type`: `"freeRun"`; \} \| \{ `type`: `"timeOfDay"`; `targetRaw`: `string` \| `number`; `stopAtZero`: `boolean`; \} \| `null` | Timer configuration/mode defining the timer's behavior. Null if not configured. |
| <a id="property-playlistid"></a> `playlistId` | `string` | Id of the playlist this timer belongs to. |
| <a id="property-projected"></a> `projected` | [`TimerState`](../index.md#timerstate) \| `null` | When the t-timer is expected to reach its anchor part, for the over/under. Running means progressing towards the anchor, paused means pushing it later. |
| <a id="property-state"></a> `state` | [`TimerState`](../index.md#timerstate) \| `null` | The running timer. Null if not configured. Core doesn't set `pauseTime` or `resumesAt` on t-timers yet, apart from the `pauseTime` of `projected`. |
