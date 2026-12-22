---
slug: /client-sdk/structures/studio
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/studio.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# Studio

A studio: the room Sofie runs, with its playlists.

## Implements

- [`StudioData`](../interfaces/StudioData.md)

## Properties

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

### id

```ts
id: string;
```

Unique id of this object.

### name

```ts
name: string;
```

User-presentable name for the studio installation

### playlists

```ts
get playlists(): Playlist[];
```

The playlists of this studio, as the studio topic lists them.
Not a strict parent link: playlists from the resolvedPlaylist topic alone don't know their studio.

## Methods

### reloadBaseline()

```ts
reloadBaseline(): Promise<void>;
```

Regenerates the studio's baseline. Sofie refuses it while a playlist in the studio is active.

### switchRouteSet()

```ts
switchRouteSet(routeSetId, active): Promise<void>;
```

Activates or deactivates one of the studio's route sets.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `routeSetId` | `string` |
| `active` | `boolean` |

### toJSON()

```ts
toJSON(): StudioJSON;
```

A plain copy for JSON.stringify: the data fields, with the structures this one contains nested.
Anything else it points to stays an id, so there are no loops.

### upgradeBlueprint()

```ts
upgradeBlueprint(): Promise<void>;
```

Runs the blueprint upgrades of the studio.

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

