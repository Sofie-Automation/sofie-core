---
slug: /client-sdk/structures/timer
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/timing/timer.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# Timer

A timer from Sofie, read against the local clock.
Sofie only sends a new state when the timer changes course, so its value moves with time on its own.

## Properties

### isRunning

```ts
get isRunning(): boolean;
```

Whether the timer counts now, rather than holding its value.

### paused

```ts
readonly paused: boolean;
```

Whether Sofie sent the timer paused. A paused timer with a `resumesAt` in the past runs again: see `isRunning`.

### pauseTime

```ts
readonly pauseTime: number | null;
```

When a running timer stops and holds its value, as a unix time in milliseconds, if that is known in advance.

### resumesAt

```ts
readonly resumesAt: number | null;
```

When a paused timer starts to run, as a unix time in milliseconds, if that is known in advance.

### value

```ts
get value(): number;
```

The value of the timer now, in milliseconds. For a countdown, the time left: negative once it has passed zero.

### zeroTime

```ts
get zeroTime(): number;
```

When the timer reaches zero, as a unix time in milliseconds. While the timer holds, that moves with time.

## Methods

### from()

```ts
static from(state): Timer | null;
```

A timer for the state Sofie sent, or null when it sent none.

#### Parameters

| Parameter | Type | Description |
| :------ | :------ | :------ |
| `state` | [`TimerState`](../index.md#timerstate) \| `null` \| `undefined` | The timer state, if any |

### isRunningAt()

```ts
isRunningAt(now): boolean;
```

Whether the timer counts at the given time. See `isRunning`.

#### Parameters

| Parameter | Type | Description |
| :------ | :------ | :------ |
| `now` | `number` | The time to read it at, as a unix time in milliseconds |

### toJSON()

```ts
toJSON(): TimerState;
```

The state as Sofie sent it, for JSON.stringify: Timer.from turns it back into a timer.

### valueAt()

```ts
valueAt(now): number;
```

The value of the timer at the given time, in milliseconds. See `value`.

#### Parameters

| Parameter | Type | Description |
| :------ | :------ | :------ |
| `now` | `number` | The time to read it at, as a unix time in milliseconds |

### zeroTimeAt()

```ts
zeroTimeAt(now): number;
```

When the timer reaches zero, seen at the given time. See `zeroTime`.

#### Parameters

| Parameter | Type | Description |
| :------ | :------ | :------ |
| `now` | `number` | The time to read it at, as a unix time in milliseconds |

