---
slug: /client-sdk/managers/ad-lib-manager
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/managers/adLibManager.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# AdLibManager

Rundown, global and bucket adLibs: each is linked below its part, its playlist or its bucket.

## Properties

| Property | Modifier | Type | Default value | Description |
| :------ | :------ | :------ | :------ | :------ |
| <a id="property-parents"></a> `parents` | `public readonly` | `LinkedManager`[] | `[]` | The managers of the level above: where this level's entities can have their parent. |

## Methods

### all()

```ts
all(): AdLib[];
```

Every cached structure of this type.

### apply()

```ts
apply(event): void;
```

Applies one event from a granular source, keeping parents before children.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `event` | `GranularEvent`\<`AdLibEntity`\> |

### childrenOf()

```ts
childrenOf(parentId, parentManager?): AdLib[];
```

The cached entities under one parent, sorted by rankOf.
The parent manager is only needed where entities can have parents of more than one kind.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `parentId` | `string` |
| `parentManager?` | `LinkedManager` |

### clear()

```ts
clear(): void;
```

Drops every entity of this level and below, for when this level is no longer fed and would go stale.

### get()

```ts
get(id): AdLib | undefined;
```

The structure with this id, or undefined while it isn't cached.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `id` | `string` |

### trackWhileObserved()

```ts
trackWhileObserved(start, untrackDelayMs): void;
```

Makes this manager fetch its entities while a reaction (useSofie, client.watch) reads it.
Plain reads outside a reaction don't start anything: they only see what is cached already.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `start` | `Object` |
| `untrackDelayMs` | `number` |

