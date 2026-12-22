---
slug: /client-sdk/structures/piece
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/piece.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# Piece

A piece of a part: one item that plays while the part is on air, like a camera, a clip or a graphic.

## Implements

- [`PieceData`](../interfaces/PieceData.md)

## Properties

### abSessions?

```ts
abSessions?: AbSessionAssignment[];
```

Optional AB playback session assignments for this piece

### client

```ts
readonly client: SofieClient;
```

The client this object belongs to.

### createdByAdLib

```ts
createdByAdLib: boolean;
```

Whether this piece was created by an adlib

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

### instanceId?

```ts
instanceId?: string;
```

Unique id of the piece instance

### invalid

```ts
invalid: boolean;
```

Whether this piece is invalid and should be ignored

### isActive

```ts
isActive: boolean;
```

Whether the piece is on air.

### name

```ts
name: string;
```

User-facing name of the piece

### notifications

```ts
get notifications(): Notification[];
```

The notifications about this piece.

### outputLayer

```ts
get outputLayer(): OutputLayer | undefined;
```

The output layer this piece plays out through, or undefined while it isn't known (yet).

### packages

```ts
get packages(): Package[];
```

The status of the media packages this piece uses.

### part

```ts
get part(): Part | undefined;
```

The part this piece belongs to, or undefined while it isn't known (yet).

### pieceId

```ts
pieceId: string;
```

Id of the piece in Sofie, the same in every part it spans.

### playlist

```ts
get playlist(): Playlist | undefined;
```

The playlist this piece belongs to, or undefined while it isn't known (yet).

### priority

```ts
priority: number;
```

Priority of the piece

### publicData?

```ts
publicData?: any;
```

Optional arbitrary data

### rundown

```ts
get rundown(): Rundown | undefined;
```

The rundown this piece belongs to, or undefined while it isn't known (yet).

### segment

```ts
get segment(): Segment | undefined;
```

The segment this piece belongs to, or undefined while it isn't known (yet).

### sessions

```ts
get sessions(): AbSession[];
```

The AB playback sessions this piece uses, with the players they got.
Empty while the piece isn't on air: only sessions of pieces on air are known for now.
abSessions keeps the raw assignments, which planned pieces can carry too.

### sourceLayer

```ts
get sourceLayer(): SourceLayer | undefined;
```

The source layer this piece plays on, or undefined while it isn't known (yet).

### tags?

```ts
tags?: string[];
```

Optional tags attached to this piece

### timing

```ts
timing: PieceTiming;
```

Where the piece sits in its part.

## Methods

### toJSON()

```ts
toJSON(): PieceJSON;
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

