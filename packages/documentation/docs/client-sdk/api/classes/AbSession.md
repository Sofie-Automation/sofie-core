---
slug: /client-sdk/structures/ab-session
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/abSession.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# AbSession

An AB playback session of the active playlist, with the player it got.
Only sessions of pieces on air are known for now.

## Implements

- [`AbSessionData`](../interfaces/AbSessionData.md)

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

### pieces

```ts
get pieces(): Piece[];
```

The pieces on air that use this session.

### playerId

```ts
playerId: string | number;
```

The assigned player ID

### playlist

```ts
get playlist(): Playlist | undefined;
```

The playlist this session belongs to, or undefined while it isn't known (yet).

### poolName

```ts
poolName: string;
```

The name of the AB Pool this session is for

### sessionName

```ts
sessionName: string;
```

Name of the session

## Methods

### toJSON()

```ts
toJSON(): AbSessionJSON;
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

