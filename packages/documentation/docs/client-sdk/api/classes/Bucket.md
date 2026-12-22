---
slug: /client-sdk/structures/bucket
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/bucket.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# Bucket

A bucket of adLibs in a studio, kept outside any rundown, for the operator to run any time.

## Implements

- [`BucketData`](../interfaces/BucketData.md)

## Properties

### adLibs

```ts
get adLibs(): AdLib[];
```

The adLibs in this bucket.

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

### name

```ts
name: string;
```

The user defined bucket name

## Methods

### delete()

```ts
delete(): Promise<void>;
```

Deletes this bucket.

### deleteAdLibs()

```ts
deleteAdLibs(): Promise<void>;
```

Deletes every adLib in this bucket.

### importAdLib()

```ts
importAdLib(adLib): Promise<void>;
```

Imports an adLib into this bucket, replacing the one with the same externalId.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `adLib` | [`BucketAdLibImport`](../interfaces/BucketAdLibImport.md) |

### toJSON()

```ts
toJSON(): BucketJSON;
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

