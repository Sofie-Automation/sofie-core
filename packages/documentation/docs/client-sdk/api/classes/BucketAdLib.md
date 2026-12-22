---
slug: /client-sdk/structures/bucket-ad-lib
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/adLib.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# BucketAdLib

An adLib in a bucket. A bucket isn't part of any playlist, so it runs in the active one unless told otherwise.

## Extends

- [`AdLib`](AdLib.md)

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
get parent(): Bucket | undefined;
```

The bucket of this adLib, or undefined while it isn't known (yet).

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

### delete()

```ts
delete(): Promise<void>;
```

Deletes the adLib from its bucket.

### execute()

```ts
execute(options?): Promise<void>;
```

Executes the adLib in the given playlist, or the active one.
Sofie refuses it unless that playlist is active with a part on air.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `options?` | [`AdLibExecuteOptions`](../interfaces/AdLibExecuteOptions.md) & `object` |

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

