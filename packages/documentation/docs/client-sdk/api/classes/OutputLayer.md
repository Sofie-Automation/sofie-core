---
slug: /client-sdk/structures/output-layer
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/outputLayer.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# OutputLayer

An output layer of the playlist: where pieces end up, like the program output.

## Implements

- [`OutputLayerData`](../interfaces/OutputLayerData.md)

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

### sourceLayers

```ts
get sourceLayers(): SourceLayer[];
```

The source layers that play out through this layer, as far as they are known.

## Methods

### toJSON()

```ts
toJSON(): OutputLayerJSON;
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

