---
slug: /client-sdk/structures/output-layer
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/outputLayer.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# OutputLayer

An output layer of the playlist: where pieces end up, like the program output.

## Properties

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

### isFlattened

```ts
isFlattened: boolean;
```

Whether the output layer is flattened

### isPGM

```ts
isPGM: boolean;
```

Whether PGM treatment should be in effect

### name

```ts
name: string;
```

User-presentable name of the output layer

### playlist

```ts
get playlist(): Playlist | undefined;
```

The playlist this layer belongs to, or undefined while it isn't known (yet).

### playlistId

```ts
playlistId: string;
```

Id of the playlist this layer belongs to.

### sourceLayerIds

```ts
sourceLayerIds: string[];
```

The set of sourceLayer ids that feed this output layer

### sourceLayers

```ts
get sourceLayers(): SourceLayer[];
```

The source layers that play out through this layer, as far as they are known.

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

