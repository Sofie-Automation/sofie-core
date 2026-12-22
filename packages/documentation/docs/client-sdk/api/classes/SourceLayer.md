---
slug: /client-sdk/structures/source-layer
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/sourceLayer.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# SourceLayer

A source layer of the playlist: the kind of content a piece is, like a camera or a graphic.

## Implements

- [`SourceLayerData`](../interfaces/SourceLayerData.md)

## Properties

### abbreviation

```ts
abbreviation: string;
```

Abbreviation for display

### client

```ts
readonly client: SofieClient;
```

The client this object belongs to.

### id

```ts
id: string;
```

Unique id of this object.

### isHidden

```ts
isHidden: boolean;
```

Whether the source layer is hidden in the UI

### name

```ts
name: string;
```

User-presentable name of the source layer

### playlist

```ts
get playlist(): Playlist | undefined;
```

The playlist this layer belongs to, or undefined while it isn't known (yet).

### rank

```ts
rank: number;
```

Rank for ordering

### type

```ts
type: number;
```

Source layer content type (numeric enum)

## Methods

### clear()

```ts
clear(): Promise<void>;
```

Stops whatever plays on this layer. See Playlist.clearSourceLayers.

### recallSticky()

```ts
recallSticky(): Promise<void>;
```

Plays the last sticky piece of this layer again.
Sofie refuses it while the playlist isn't active, the layer isn't sticky, or it has no sticky piece yet.

### toJSON()

```ts
toJSON(): SourceLayerJSON;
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

