---
slug: /client-sdk/structures/rundown
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/rundown.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# Rundown

A rundown of a playlist, made of segments.

## Implements

- [`RundownData`](../interfaces/RundownData.md)

## Properties

### client

```ts
readonly client: SofieClient;
```

The client this object belongs to.

### description?

```ts
description?: string;
```

Optional description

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

### isLive

```ts
get isLive(): boolean;
```

Whether the live part is in this rundown.

### isNext

```ts
get isNext(): boolean;
```

Whether the next part is in this rundown.

### name

```ts
name: string;
```

User-presentable name of the rundown

### notifications

```ts
get notifications(): Notification[];
```

The notifications about this rundown itself. See notificationsWithChildren for those about what is in it too.

### notificationsWithChildren

```ts
get notificationsWithChildren(): Notification[];
```

The notifications about this rundown, and about each of its segments and everything in them.

### parts

```ts
get parts(): Part[];
```

All parts in this rundown, in show order.

### playlist

```ts
get playlist(): Playlist | undefined;
```

The playlist this rundown belongs to, or undefined while it isn't known (yet).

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

### segments

```ts
get segments(): Segment[];
```

The segments in this rundown, sorted by rank.

## Methods

### activateAdLibTesting()

```ts
activateAdLibTesting(): Promise<void>;
```

Starts AdLib testing in this rundown. See Playlist.activateAdLibTesting.

### setAsNext()

```ts
setAsNext(): Promise<void>;
```

Makes the first playable part of this rundown's first playable segment the next part. See Segment.setAsNext.

### take()

```ts
take(): Promise<void>;
```

Takes the first playable part of this rundown's first playable segment on air. See Segment.take.

### toJSON()

```ts
toJSON(): RundownJSON;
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

