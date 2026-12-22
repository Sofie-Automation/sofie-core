---
slug: /client-sdk/structures/segment
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/segment.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# Segment

A segment of a rundown, made of parts: usually one story of the show.

## Implements

- [`SegmentData`](../interfaces/SegmentData.md)

## Properties

### additionalProperties?

```ts
additionalProperties?: Record<string, any>;
```

Fields the gateway sends beyond its schema.

### client

```ts
readonly client: SofieClient;
```

The client this object belongs to.

### externalId

```ts
externalId: string;
```

Id normally sourced from the ingest system

### id

```ts
id: string;
```

Unique id of this object.

### identifier

```ts
identifier: string;
```

User-facing identifier from the source system

### isAdLibTesting

```ts
get isAdLibTesting(): boolean;
```

Whether this is the segment Sofie adds to a rundown for AdLib testing.
The LSG doesn't send that, so it's recognised by the fixed external id Sofie gives it.

### isHidden

```ts
isHidden: boolean;
```

Whether the segment is hidden

### isLive

```ts
get isLive(): boolean;
```

Whether the live part is in this segment.

### isNext

```ts
get isNext(): boolean;
```

Whether the next part is in this segment.

### isPlayable

```ts
get isPlayable(): boolean;
```

Whether this segment has a part Sofie can play.

### name

```ts
name: string;
```

Name of the segment

### notifications

```ts
get notifications(): Notification[];
```

The notifications about this segment itself. See notificationsWithChildren for those about what is in it too.

### notificationsWithChildren

```ts
get notificationsWithChildren(): Notification[];
```

The notifications about this segment, and about each of its parts and everything in them.

### parts

```ts
get parts(): Part[];
```

The parts in this segment, sorted by rank.

### playlist

```ts
get playlist(): Playlist | undefined;
```

The playlist this segment belongs to, or undefined while it isn't known (yet).

### publicData?

```ts
publicData?: any;
```

Optional arbitrary data

### rank

```ts
rank: number;
```

Rank for ordering

### rundown

```ts
get rundown(): Rundown | undefined;
```

The rundown this segment belongs to, or undefined while it isn't known (yet).

### timing

```ts
timing: SegmentTiming;
```

The planned length of the segment, and timers for how it is going.

## Methods

### queueAsNext()

```ts
queueAsNext(): Promise<void>;
```

Queues this segment: playback jumps to it once the live segment ends.
If the next part is outside the live segment, this segment's first part becomes next right away instead.

### setAsNext()

```ts
setAsNext(): Promise<void>;
```

Makes the first playable part of this segment the next part.

### take()

```ts
take(): Promise<void>;
```

Takes the first playable part of this segment on air: sets the segment as next, then takes. See Playlist.take.

### toJSON()

```ts
toJSON(): SegmentJSON;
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

