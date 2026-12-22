---
slug: /client-sdk/managers/piece-manager
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/managers/pieceManager.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# PieceManager

Holds the active playlist's pieces: read them with get and all.

## Properties

| Property | Modifier | Type | Default value | Description |
| :------ | :------ | :------ | :------ | :------ |
| <a id="property-parents"></a> `parents` | `public readonly` | `LinkedManager`[] | `[]` | The managers of the level above: where this level's entities can have their parent. |

## Methods

### all()

```ts
all(): Piece[];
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
| `event` | `GranularEvent`\<`PieceEntity`\> |

### childrenOf()

```ts
childrenOf(parentId, parentManager?): Piece[];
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
get(id): Piece | undefined;
```

The structure with this id, or undefined while it isn't cached.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `id` | `string` |

### getByInstanceId()

```ts
getByInstanceId(instanceId): Piece | undefined;
```

The piece with this instance id, or undefined if it isn't cached.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `instanceId` | `string` |

### getByPieceId()

```ts
getByPieceId(pieceId): Piece | undefined;
```

A piece with this Sofie piece id, or undefined if none is cached. A piece that spans parts gives the one in its first part.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `pieceId` | `string` |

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

