---
title: Starting Timers
sidebar_position: 2
---

# Starting Timers

## Choosing a timer

Every playlist has three timers, numbered `1`, `2` and `3`.
They always exist and are selected by number with `context.getTimer(index)`.
Any other index throws.

```ts
const timer = context.getTimer(1)
```

`getTimer()` returns an `IPlaylistTTimer`.
All methods on this page are members of it.

## Setting the label

```ts
timer.setLabel('Break')
```

Sets the label shown next to the timer in the UI.
The label is kept when the timer is started in another mode and when it is cleared.

## Starting a timer

Starting a timer sets its mode and state, replacing the previous ones, even while the timer is running.
The label, projection and anchor part are kept.

| Argument                                | `startCountdown()`         | `startTimeOfDay()`                                                                            | `startFreeRun()` | Description                                                       |
| --------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------- | ---------------- | ----------------------------------------------------------------- |
| First argument                          | `duration` in milliseconds | `target` unix timestamp <br /> or <br /> a [chrono](https://github.com/wanasit/chrono) string | -                | The duration to count down from, or the time to count down to     |
| `options.stopAtZero` <br /> (optional)  | default `true`             | default `true`                                                                                | -                | Show `0` once the timer runs out, instead of a negative overrun   |
| `options.startPaused` <br /> (optional) | default `false`            | -                                                                                             | default `false`  | Set the timer up without starting it. Resume it later to start it |

### Countdown

```ts
timer.startCountdown(5 * 60 * 1000) // 5 minutes
timer.startCountdown(5 * 60 * 1000, { stopAtZero: false, startPaused: true })
```

The duration must be greater than zero, otherwise the call throws.

### Time of day

```ts
timer.startTimeOfDay('18:29:30')
timer.startTimeOfDay('2026-12-31T23:59:59Z', { stopAtZero: false })
timer.startTimeOfDay(1798761599000) // Unix timestamp in milliseconds
```

A string target is parsed with [chrono](https://github.com/wanasit/chrono), in the server's timezone.
A time without a date resolves to its **next** occurrence: `startTimeOfDay('14:30')` at 15:00 counts down to 14:30 tomorrow.
A full date is used as given, even if it is in the past.
A string that can't be parsed throws.

A number is used as-is, even if it is in the past.

### Free run

```ts
timer.startFreeRun()
timer.startFreeRun({ startPaused: true })
```

With `startPaused: true`, the timer stays at zero until resumed.

## Where you can use timers

### In blueprints

`getTimer()` is available in these ShowStyle blueprint methods:

- `onRundownActivate`, `onRundownDeActivate`
- `onRundownFirstTake`, `onPreTake`, `onTake`, `onPostTake`
- `onSetAsNext`
- `executeAction`
- `syncIngestUpdateToPartInstance`

It is not available during ingest (`getRundown`, `getSegment`), because timers belong to the playlist, not to the rundown data.

Timer changes are applied as each method is called, and are saved together with the other changes made by the blueprint method.
Whether they are kept when the blueprint method throws depends on the method:

| Blueprint method                                                                                                     | When it throws                                                        |
| -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `executeAction`                                                                                                      | The action fails, and timer changes are discarded                     |
| `syncIngestUpdateToPartInstance`                                                                                     | Timer changes are rolled back                                         |
| `onRundownActivate`, `onRundownDeActivate`, `onRundownFirstTake`, `onPreTake`, `onTake`, `onPostTake`, `onSetAsNext` | The error is logged, and timer changes made before the error are kept |

### Over HTTP

External systems can start and control timers through the REST API.
See [HTTP API](./http-api.md).

### In the Live Status Gateway

The `activePlaylist` and `resolvedPlaylist` topics include a `tTimers` array with all three timers.
The gateway is read-only and can't start or change timers.

| Field          | Description                                                                 |
| -------------- | --------------------------------------------------------------------------- |
| `index`        | The timer number: `1`, `2` or `3`                                           |
| `label`        | The label set by the blueprint                                              |
| `configured`   | `false` if the timer is unset                                               |
| `mode`         | The mode and its settings, or `null` if the timer is unset                  |
| `state`        | The running or paused state, or `null` if the timer is unset                |
| `projected`    | The projection, in the same format as `state`, or `null` if there isn't one |
| `anchorPartId` | The ID of the anchor part, or `null` if there isn't one                     |

The gateway sends the raw state, not a ready-to-display value.
See [How Timers Work](./how-timers-work.md#calculating-the-current-value) for how to calculate the current value.
