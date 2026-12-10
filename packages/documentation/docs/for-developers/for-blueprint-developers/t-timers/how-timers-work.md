---
title: How Timers Work
sidebar_position: 1
---

# How Timers Work

Sofie does not update a T-timer as time passes.
A timer is stored as a point in time, and each client calculates the current value from it when needed.
This applies equally to the Sofie UI, to blueprints, and to clients of the Live Status Gateway.
As a result, every screen shows the same value without Sofie sending periodic updates.

## What a timer stores

| Field            | Meaning                                                                      | Changed by                                                         |
| ---------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `index`          | The timer number: `1`, `2` or `3`                                            | Never                                                              |
| `label`          | The label shown next to the timer                                            | `setLabel()`                                                       |
| `mode`           | How the timer counts, with its settings. `null` when the timer is unset.     | Starting the timer, `setDuration()`, clearing                      |
| `state`          | Where the timer is in time. `null` when the timer is unset.                  | Starting, pausing, resuming, restarting, `setDuration()`, clearing |
| `projectedState` | When Sofie expects the show to reach the timer's target, used for over/under | Projection methods, automatic recalculation                        |
| `anchorPartId`   | The part the projection is calculated towards                                | Projection methods                                                 |

The settings stored in `mode` depend on the mode:

| Mode        | Settings                                                                              |
| ----------- | ------------------------------------------------------------------------------------- |
| `countdown` | `duration`: the original duration in milliseconds, used by `restart()`. `stopAtZero`. |
| `timeOfDay` | `targetRaw`: the target exactly as given, a string or a Unix timestamp. `stopAtZero`. |
| `freeRun`   | None                                                                                  |

`targetRaw` is kept unparsed so that `restart()` can parse it again and move to the next occurrence.

## State

```ts
type TimerState =
	| { paused: false; zeroTime: number; pauseTime?: number | null }
	| { paused: true; duration: number; pauseTime?: number | null }
```

| Field       | Present when | Meaning                                                                                                                                                                           |
| ----------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `zeroTime`  | Running      | Unix timestamp in milliseconds at which the value is zero. For a free-run timer, the moment counting started.                                                                     |
| `duration`  | Paused       | The frozen value in milliseconds.                                                                                                                                                 |
| `pauseTime` | Projections  | Unix timestamp at which the projection stops advancing, when the current part runs out of time. Not set on a timer's own state. See [Projections](./projections.mdx#anchor-part). |

Pausing replaces `zeroTime` with `duration`, the value at the moment of pausing, so the value shown doesn't change.
Resuming replaces `duration` with a new `zeroTime`, calculated as now plus `duration`.

Each state stores what stays constant in it.

- A running timer has a fixed moment in time where it reaches zero. The value would change every millisecond, so it is not stored or tracked by Sofie.
- A paused timer has a frozen value and the moment of zero keeps moving. In this case only the duration is stored.

The stored state therefore only changes when a method changes the timer, never as time passes.

## Value and sign convention

The value of a running timer is `zeroTime - now`.
Positive values are time remaining.
Negative values are time past zero.

| Mode        | Before zero          | After zero                      |
| ----------- | -------------------- | ------------------------------- |
| `countdown` | Positive, decreasing | Negative, the overrun           |
| `timeOfDay` | Positive, decreasing | Negative, time since the target |
| `freeRun`   | -                    | Negative, the elapsed time      |

A free-run timer stores the moment it started as `zeroTime`, so its value is always negative.
A free-run timer started 90 seconds ago has the value `-90000`.

## Calculating the current value

```ts
function currentValue(state: TimerState, now: number): number {
	if (state.paused) return state.duration
	if (state.pauseTime != null && now >= state.pauseTime) return state.zeroTime - state.pauseTime
	return state.zeroTime - now
}
```

The value does not take `stopAtZero` into account.
The Sofie UI displays a negative value as `0` when the mode has `stopAtZero: true`.

In blueprints, `getDuration()` returns this value and `getZeroTime()` returns the matching zero time.
