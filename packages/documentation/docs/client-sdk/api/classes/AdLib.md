---
slug: /client-sdk/structures/ad-lib
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/adLib.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# AdLib

A rundown, global or bucket adLib: they look the same, and differ in where they live and how they're executed.
Every adLib is one of RundownAdLib, GlobalAdLib or BucketAdLib.

## Extended by

- [`RundownAdLib`](RundownAdLib.md)
- [`GlobalAdLib`](GlobalAdLib.md)
- [`BucketAdLib`](BucketAdLib.md)

## Implements

- [`AdLibData`](../interfaces/AdLibData.md)

## Properties

### actionType

```ts
actionType: AdLibActionType[];
```

The available action type names that can be used to modify the execution of the AdLib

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

### externalId?

```ts
externalId?: string;
```

Only bucket adLibs carry it.

### id

```ts
id: string;
```

Unique id of this object.

### name

```ts
name: string;
```

The user defined AdLib name

### optionsSchema?

```ts
optionsSchema?: string;
```

JSON schema definition of the adLib properties that can be modified using the adLibOptions property in executeAdLib

### outputLayer?

```ts
outputLayer?: string;
```

The name of the output layer.

### packages

```ts
get packages(): Package[];
```

The status of the media packages this adLib uses.

### parent

```ts
get parent(): 
  | Playlist
  | Part
  | Bucket
  | undefined;
```

Where the adLib lives: its part (rundown adLib), its playlist (global adLib) or its bucket.

##### Returns

  \| [`Playlist`](Playlist.md)
  \| [`Part`](Part.md)
  \| [`Bucket`](Bucket.md)
  \| `undefined`

### publicData?

```ts
publicData?: any;
```

Optional arbitrary data

### rank?

```ts
rank?: number;
```

The rank the blueprint gave it among the adLibs of its part, playlist or bucket. An adLib action can have none.

### sourceLayer

```ts
sourceLayer: string;
```

The name of the source layer.

### tags?

```ts
tags?: string[];
```

Tags attached to this AdLib

## Methods

### execute()

```ts
abstract execute(options?): Promise<void>;
```

Executes the adLib in its playlist.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `options?` | [`AdLibExecuteOptions`](../interfaces/AdLibExecuteOptions.md) |

### toJSON()

```ts
toJSON(): AdLibJSON;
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

