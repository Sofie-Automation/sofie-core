---
slug: /client-sdk/snapshots/t-timer-data
displayed_sidebar: clientSdk
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/tTimer.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# TTimerData

The data fields of a t-timer.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-configured"></a> `configured` | `boolean` | Whether the timer has been configured (mode and state are not null) |
| <a id="property-id"></a> `id` | `string` | Unique id of the t-timer. |
| <a id="property-index"></a> `index` | `TTimerIndex` | Timer index (1-3). The playlist always has 3 T-timer slots. |
| <a id="property-label"></a> `label` | `string` | User-defined label for the timer |
| <a id="property-mode"></a> `mode` | `TimerModeCountdown` \| `TimerModeFreeRun` \| `TimerModeTimeOfDay` \| `null` | Timer configuration/mode defining the timer's behavior. Null if not configured. |
| <a id="property-projected"></a> `projected` | [`Timer`](../classes/Timer.md) \| `null` | When the t-timer is expected to reach its anchor part, for the over/under. Running means progressing towards the anchor, paused means pushing it later. |
| <a id="property-state"></a> `state` | [`Timer`](../classes/Timer.md) \| `null` | The running timer. Null if not configured. Core doesn't set `pauseTime` or `resumesAt` on t-timers yet, apart from the `pauseTime` of `projected`. |
