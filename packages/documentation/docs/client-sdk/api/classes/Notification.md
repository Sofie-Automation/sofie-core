---
slug: /client-sdk/structures/notification
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/notification.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# Notification

A message from Sofie, like a missing media file, about a rundown, playlist, segment, part or piece.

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

### relatedTo

```ts
relatedTo: 
  | NotificationTargetRundown
  | NotificationTargetRundownPlaylist
  | NotificationTargetPartInstance
  | NotificationTargetPieceInstance
  | NotificationTargetSegment
  | NotificationTargetPart
  | NotificationTargetUnknown;
```

Describes what the notification is related to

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

## Methods

### watch()

```ts
watch<V>(selector, listener): Unsubscribe;
```

Calls the listener whenever the selected value of this structure changes, as client.watch does.
Stops by itself once the structure is deleted.

#### Type Parameters

| Type Parameter |
| :------ |
| <a id="type-parameter-v"></a> `V` |

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `selector` | `Object` |
| `listener` | `Object` |

