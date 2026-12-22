---
slug: /client-sdk/structures/t-timer
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/tTimer.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# TTimer

One of the three t-timers of a playlist: a clock the show is run by, counting up or down.

## Implements

- [`TTimerData`](../interfaces/TTimerData.md)

## Properties

### anchorPart

```ts
get anchorPart(): Part | undefined;
```

The part this t-timer is anchored to, or undefined if it has none (or it isn't known yet).

### client

```ts
readonly client: SofieClient;
```

The client this object belongs to.

### configured

```ts
configured: boolean;
```

Whether the timer has been configured (mode and state are not null)

### id

```ts
id: string;
```

Unique id of this object.

### index

```ts
index: TTimerIndex;
```

Timer index (1-3). The playlist always has 3 T-timer slots.

### isPaused

```ts
get isPaused(): boolean;
```

Whether the t-timer is frozen at a duration. Neither running nor paused means stopped.

### isRunning

```ts
get isRunning(): boolean;
```

Whether the t-timer is progressing with real time.

### label

```ts
label: string;
```

User-defined label for the timer

### mode

```ts
mode: TimerModeCountdown | TimerModeFreeRun | TimerModeTimeOfDay | null;
```

Timer configuration/mode defining the timer's behavior. Null if not configured.

### playlist

```ts
get playlist(): Playlist | undefined;
```

The playlist this t-timer belongs to, or undefined while it isn't known (yet).

### projected

```ts
projected: Timer | null;
```

When the t-timer is expected to reach its anchor part, for the over/under. Running means progressing towards the anchor, paused means pushing it later.

### state

```ts
state: Timer | null;
```

The running timer. Null if not configured.
Core doesn't set `pauseTime` or `resumesAt` on t-timers yet, apart from the `pauseTime` of `projected`.

## Methods

### clearProjection()

```ts
clearProjection(): Promise<void>;
```

Clears the timer's projected time.

### countdown()

```ts
countdown(durationMs, options?): Promise<void>;
```

Starts counting down from durationMs.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `durationMs` | `number` |
| `options?` | `Object` |

### freeRun()

```ts
freeRun(options?): Promise<void>;
```

Starts counting up from zero.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `options?` | `Object` |

### pause()

```ts
pause(): Promise<void>;
```

Pauses the timer.

### restart()

```ts
restart(): Promise<void>;
```

Starts the t-timer over in its current mode, staying paused or running.
A countdown goes back to its full duration, a free run to zero, a time of day to its next target.

### resume()

```ts
resume(): Promise<void>;
```

Resumes the timer after a pause.

### setAnchorPart()

```ts
setAnchorPart(part): Promise<void>;
```

Anchors the t-timer to a part, so Sofie calculates the projection from it.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `part` | [`Part`](Part.md) |

### setProjectedDuration()

```ts
setProjectedDuration(durationMs, options?): Promise<void>;
```

Sets the projection as a duration from now.
A paused projection doesn't move as time passes.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `durationMs` | `number` |
| `options?` | `Object` |

### setProjectedTime()

```ts
setProjectedTime(time, options?): Promise<void>;
```

Sets the projection: when the t-timer is expected to reach its target, as a unix time in milliseconds.
A paused projection doesn't move as time passes.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `time` | `number` |
| `options?` | `Object` |

### toJSON()

```ts
toJSON(): TTimerJSON;
```

A plain copy for JSON.stringify: the data fields, with the structures this one contains nested.
Anything else it points to stays an id, so there are no loops.

### watch()

```ts
watch<V>(
   selector, 
   listener, 
   options?
): Unsubscribe;
```

Calls the listener whenever the selected value of this structure changes, as client.watch does.
Stops by itself once the structure is deleted, or once the signal aborts.

#### Type Parameters

| Type Parameter |
| :------ |
| <a id="type-parameter-v"></a> `V` |

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `selector` | `Object` |
| `listener` | `Object` |
| `options?` | [`ListenOptions`](../interfaces/ListenOptions.md) |

