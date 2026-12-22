---
slug: /client-sdk/client/sofie-client
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/client/index.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# SofieClient

The client for one Sofie system: its live state through the Live Status Gateway, and its actions through the REST API.
Read the state through the managers, like client.playlists, and follow it with on or watch.

## Extends

- `EventEmitter`\<[`ClientEvents`](../interfaces/ClientEvents.md)\>

## Constructors

### Constructor

```ts
new SofieClient(options?): SofieClient;
```

Creates a client and connects it to Sofie.
With no options, it connects to the REST API and the LSG on localhost.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `options?` | [`SofieClientOptions`](../interfaces/SofieClientOptions.md) |

## Properties

| Property | Modifier | Type | Description |
| :------ | :------ | :------ | :------ |
| <a id="property-absessions"></a> `abSessions` | `public readonly` | [`AbSessionManager`](AbSessionManager.md) | The AB sessions of the pieces on air, with the players they got. |
| <a id="property-adlibs"></a> `adLibs` | `public readonly` | [`AdLibManager`](AdLibManager.md) | The adLibs of the active playlist (rundown and global) and of the buckets. |
| <a id="property-buckets"></a> `buckets` | `public readonly` | [`BucketManager`](BucketManager.md) | Every bucket of the studio's adLibs. |
| <a id="property-notifications"></a> `notifications` | `public readonly` | [`NotificationManager`](NotificationManager.md) | Every active notification. |
| <a id="property-outputlayers"></a> `outputLayers` | `public readonly` | [`OutputLayerManager`](OutputLayerManager.md) | The active playlist's output layers. |
| <a id="property-packages"></a> `packages` | `public readonly` | [`PackageManager`](PackageManager.md) | Every package the active playlist expects, with its status. |
| <a id="property-parts"></a> `parts` | `public readonly` | [`PartManager`](PartManager.md) | Every part of the active playlist. |
| <a id="property-pieces"></a> `pieces` | `public readonly` | [`PieceManager`](PieceManager.md) | Every piece of the active playlist. |
| <a id="property-playlists"></a> `playlists` | `public readonly` | [`PlaylistManager`](PlaylistManager.md) | Every playlist, with the active one as playlists.active. |
| <a id="property-prefixed"></a> `prefixed` | `static` | `string` \| `boolean` | - |
| <a id="property-rest"></a> `rest` | `public readonly` | `RestHandler` | The REST API calls behind the structures' actions, by area. Prefer the actions, like playlist.take(). |
| <a id="property-rundowns"></a> `rundowns` | `public readonly` | [`RundownManager`](RundownManager.md) | Every rundown of the active playlist. |
| <a id="property-segments"></a> `segments` | `public readonly` | [`SegmentManager`](SegmentManager.md) | Every segment of the active playlist. |
| <a id="property-sourcelayers"></a> `sourceLayers` | `public readonly` | [`SourceLayerManager`](SourceLayerManager.md) | The active playlist's source layers. |
| <a id="property-studios"></a> `studios` | `public readonly` | [`StudioManager`](StudioManager.md) | Every studio. |
| <a id="property-ttimers"></a> `tTimers` | `public readonly` | [`TTimerManager`](TTimerManager.md) | The active playlist's t-timers. |

## Methods

### addListener()

```ts
addListener<E>(
   event, 
   listener, 
   options?
): this;
```

Same as on.

#### Type Parameters

| Type Parameter |
| :------ |
| <a id="type-parameter-e"></a> `E` *extends* keyof [`ClientEvents`](../interfaces/ClientEvents.md) |

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `event` | `E` |
| `listener` | `Object` |
| `options?` | [`ClientListenOptions`](../interfaces/ListenOptions.md#clientlistenoptions) |

### connect()

```ts
connect(): void;
```

Connects to the Live Status Gateway. Called by the constructor.
After a failed attempt the connection keeps retrying by itself, unless reconnectDelayMs is false.

### disconnect()

```ts
disconnect(): void;
```

Disconnects from the Live Status Gateway and stops reconnecting, until connect() is called again.

### emit()

```ts
emit<T>(event, ...args): boolean;
```

Calls each of the listeners registered for a given event.

#### Type Parameters

| Type Parameter |
| :------ |
| <a id="type-parameter-t"></a> `T` *extends* keyof [`ClientEvents`](../interfaces/ClientEvents.md) |

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `event` | `T` |
| ...`args` | `ArgumentMap`\<[`ClientEvents`](../interfaces/ClientEvents.md)\>\[`Extract`\<`T`, keyof [`ClientEvents`](../interfaces/ClientEvents.md)\>\] |

### eventNames()

```ts
eventNames(): (keyof ClientEvents)[];
```

Return an array listing the events for which the emitter has registered
listeners.

### listenerCount()

```ts
listenerCount(event): number;
```

Return the number of listeners listening to a given event.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `event` | keyof [`ClientEvents`](../interfaces/ClientEvents.md) |

### listeners()

```ts
listeners<T>(event): ((...args) => void)[];
```

Return the listeners registered for a given event.

#### Type Parameters

| Type Parameter |
| :------ |
| <a id="type-parameter-t-1"></a> `T` *extends* keyof [`ClientEvents`](../interfaces/ClientEvents.md) |

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `event` | `T` |

### off()

```ts
off<E>(
   event, 
   listener?, 
   options?
): this;
```

Same as removeListener.

#### Type Parameters

| Type Parameter |
| :------ |
| <a id="type-parameter-e-1"></a> `E` *extends* keyof [`ClientEvents`](../interfaces/ClientEvents.md) |

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `event` | `E` |
| `listener?` | `Object` |
| `options?` | [`ClientUnlistenOptions`](../interfaces/ListenOptions.md#clientunlistenoptions) |

### on()

```ts
on<E>(
   event, 
   listener, 
   options?
): this;
```

Add a listener for a given event.

#### Type Parameters

| Type Parameter |
| :------ |
| <a id="type-parameter-e-2"></a> `E` *extends* keyof [`ClientEvents`](../interfaces/ClientEvents.md) |

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `event` | `E` |
| `listener` | `Object` |
| `options?` | [`ClientListenOptions`](../interfaces/ListenOptions.md#clientlistenoptions) |

### once()

```ts
once<E>(
   event, 
   listener, 
   options?
): this;
```

Add a one-time listener for a given event.

#### Type Parameters

| Type Parameter |
| :------ |
| <a id="type-parameter-e-3"></a> `E` *extends* keyof [`ClientEvents`](../interfaces/ClientEvents.md) |

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `event` | `E` |
| `listener` | `Object` |
| `options?` | [`ClientListenOptions`](../interfaces/ListenOptions.md#clientlistenoptions) |

### removeAllListeners()

```ts
removeAllListeners(event?): this;
```

Remove all listeners, or those of the specified event.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `event?` | keyof ClientEvents |

### removeListener()

```ts
removeListener<E>(
   event, 
   listener?, 
   context?, 
   once?
): this;
```

Remove the listeners of a given event.

#### Type Parameters

| Type Parameter |
| :------ |
| <a id="type-parameter-e-4"></a> `E` *extends* keyof [`ClientEvents`](../interfaces/ClientEvents.md) |

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `event` | `E` |
| `listener?` | `Object` |
| `context?` | `unknown` |
| `once?` | `boolean` |

### take()

```ts
take(): Promise<void>;
```

Takes the next part on air in the active playlist. See Playlist.take.

### toJSON()

```ts
toJSON(): ClientJSON;
```

Everything cached, for JSON.stringify. Structures point to what they don't contain by id, which resolves within it.

### watch()

```ts
watch<T>(
   selector, 
   listener, 
   options?
): Unsubscribe;
```

Calls the listener whenever the selected value changes: the Node counterpart of useSofie.
Only the fields the selector reads are watched, and values are compared one level deep, as in useSofie.
The listener isn't called for the first value: read it from the selector yourself if you need it.
It is called once per tick, after every change in that tick, so it never sees a state halfway through a change.
With a signal, aborting it stops the watch as well.

#### Type Parameters

| Type Parameter |
| :------ |
| <a id="type-parameter-t-2"></a> `T` |

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `selector` | `Object` |
| `listener` | `Object` |
| `options?` | [`ListenOptions`](../interfaces/ListenOptions.md) |

