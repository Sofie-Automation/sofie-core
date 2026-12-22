---
slug: /client-sdk/structures/notification
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/notification.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# Notification

A message from Sofie, like a missing media file, about a rundown, playlist, segment, part or piece.

## Implements

- [`NotificationData`](../interfaces/NotificationData.md)

## Properties

### client

```ts
readonly client: SofieClient;
```

The client this object belongs to.

### created

```ts
created: number;
```

When the notification was created (Unix timestamp, ms).

### display

```ts
display: NotificationDisplayTarget[];
```

Where the notification is meant to be shown: the notification center, the header of its segment, or both.

### id

```ts
id: string;
```

Unique id of this object.

### message

```ts
message: string;
```

The message of the notification

### modified?

```ts
modified?: number;
```

When the notification last changed (Unix timestamp, ms).

### severity

```ts
severity: NotificationSeverity;
```

Severity level of the notification.

### target

```ts
get target(): 
  | Playlist
  | Rundown
  | Segment
  | Part
  | Piece
  | undefined;
```

What the notification is about: a rundown, a playlist, a segment, a part or a piece.
Undefined when the target is unknown, or isn't cached.

##### Returns

  \| [`Playlist`](Playlist.md)
  \| [`Rundown`](Rundown.md)
  \| [`Segment`](Segment.md)
  \| [`Part`](Part.md)
  \| [`Piece`](Piece.md)
  \| `undefined`

### targetType

```ts
get targetType(): NotificationTargetType;
```

The kind of structure the notification is about. Known even when target isn't.

## Methods

### isAbout()

```ts
isAbout(structure): boolean;
```

Whether the notification is about this structure.
Matched by kind and id, so it also holds for the old copy an update event passes.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `structure` | \| [`Playlist`](Playlist.md) \| [`Rundown`](Rundown.md) \| [`Segment`](Segment.md) \| [`Part`](Part.md) \| [`Piece`](Piece.md) |

### toJSON()

```ts
toJSON(): NotificationJSON;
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

