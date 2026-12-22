---
slug: /client-sdk/structures/part
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/part.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# Part

A part of a segment: what is taken on air, one after another, with its pieces.

## Implements

- [`PartData`](../interfaces/PartData.md)

## Properties

### additionalProperties?

```ts
additionalProperties?: Record<string, any>;
```

Fields the gateway sends beyond its schema.

### adLibs

```ts
get adLibs(): AdLib[];
```

The rundown adLibs of this part.

### autoNext?

```ts
autoNext?: boolean;
```

If this part will progress to the next automatically

### client

```ts
readonly client: SofieClient;
```

The client this object belongs to.

### createdByAdLib

```ts
createdByAdLib: boolean;
```

Whether this part was created by an adlib

### externalId

```ts
externalId: string;
```

Id normally sourced from the ingest system

### floated

```ts
floated: boolean;
```

Whether this part is floated and cannot be taken/nexted

### id

```ts
id: string;
```

Unique id of this object.

### instanceId

```ts
instanceId: string;
```

Unique id of the part instance

### invalid

```ts
invalid: boolean;
```

Whether this part is invalid and should not be taken

### invalidReason?

```ts
invalidReason?: PartInvalidReason;
```

Optional explanation for why the part is invalid

### isLive

```ts
get isLive(): boolean;
```

Whether this part is on air.

### isNext

```ts
get isNext(): boolean;
```

Whether this part is the one that plays after the live part.

### isPlayable

```ts
get isPlayable(): boolean;
```

Whether Sofie can play this part: it is neither invalid nor floated.

### name

```ts
name: string;
```

User-presentable name of the part

### notifications

```ts
get notifications(): Notification[];
```

The notifications about this part itself. See notificationsWithChildren for those about what is in it too.

### notificationsWithChildren

```ts
get notificationsWithChildren(): Notification[];
```

The notifications about this part, and about each of its pieces.

### pieces

```ts
get pieces(): Piece[];
```

The pieces in this part, ordered by where they start.

### playlist

```ts
get playlist(): Playlist | undefined;
```

The playlist this part belongs to, or undefined while it isn't known (yet).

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

The rundown this part belongs to, or undefined while it isn't known (yet).

### segment

```ts
get segment(): Segment | undefined;
```

The segment this part belongs to, or undefined while it isn't known (yet).

### state?

```ts
state?: ResolvedPartState;
```

Set only for the current or next part

### timing

```ts
timing: PartTiming;
```

Where the part falls in the playout, its lengths, and timers for how it is going.

### untimed

```ts
untimed: boolean;
```

Whether this part is excluded from normal timing calculations

## Methods

### setAsNext()

```ts
setAsNext(): Promise<void>;
```

Makes this part the one that plays after the live part.
Sofie refuses it while the playlist isn't active, during a hold, or when the part isn't playable.

### take()

```ts
take(): Promise<void>;
```

Takes this part on air: sets it as next unless it already is, then takes. See Playlist.take.

### toJSON()

```ts
toJSON(): PartJSON;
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

