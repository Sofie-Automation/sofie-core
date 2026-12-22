---
slug: /client-sdk/structures/playlist
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/playlist.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# Playlist

A playlist: the rundowns that are run as one show, and the actions that run it, like take.

## Implements

- [`PlaylistData`](../interfaces/PlaylistData.md)

## Properties

### abSessions

```ts
get abSessions(): AbSession[];
```

The AB playback sessions of the pieces on air in this playlist, with the players they got.

### activationStatus

```ts
activationStatus: PlaylistActivationStatus;
```

Whether this playlist is currently active or in rehearsal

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

### currentPart

```ts
get currentPart(): Part | undefined;
```

The part on air, or undefined while nothing is (or it isn't known yet).

### currentRundown

```ts
get currentRundown(): Rundown | undefined;
```

The rundown of the current part.

### currentSegment

```ts
get currentSegment(): Segment | undefined;
```

The segment of the current part.

### externalId

```ts
externalId: string;
```

Id normally sourced from the ingest system

### globalAdLibs

```ts
get globalAdLibs(): AdLib[];
```

The global adLibs of this playlist: the ones not tied to a part.

### id

```ts
id: string;
```

Unique id of this object.

### isActive

```ts
get isActive(): boolean;
```

Whether the playlist is active, on air or in rehearsal.

### isRehearsal

```ts
get isRehearsal(): boolean;
```

Whether the playlist is active in rehearsal.

### name

```ts
name: string;
```

The user defined playlist name

### nextPart

```ts
get nextPart(): Part | undefined;
```

The part that plays after the current one, or undefined while none is set (or it isn't known yet).

### nextRundown

```ts
get nextRundown(): Rundown | undefined;
```

The rundown of the next part.

### nextSegment

```ts
get nextSegment(): Segment | undefined;
```

The segment of the next part.

### notifications

```ts
get notifications(): Notification[];
```

The notifications about this playlist itself. See notificationsWithChildren for those about what is in it too.

### notificationsWithChildren

```ts
get notificationsWithChildren(): Notification[];
```

The notifications about this playlist, and about each of its rundowns and everything in them.

### outputLayers

```ts
get outputLayers(): OutputLayer[];
```

The output layers of this playlist's show style.

### packages

```ts
get packages(): Package[];
```

The status of the media packages the pieces and adLibs of this playlist use.

### parts

```ts
get parts(): Part[];
```

All parts in this playlist, in show order.

### playoutState?

```ts
playoutState?: any;
```

Blueprint-defined playout state, used to expose arbitrary information about playout

### publicData?

```ts
publicData?: any;
```

Optional arbitrary data

### quickLoop?

```ts
quickLoop?: ActivePlaylistQuickLoop | null;
```

Information about the current quickLoop, if any

### rundowns

```ts
get rundowns(): Rundown[];
```

The rundowns in this playlist, sorted by rank.

### segments

```ts
get segments(): Segment[];
```

All segments in this playlist, in show order.

### sourceLayers

```ts
get sourceLayers(): SourceLayer[];
```

The source layers of this playlist's show style, sorted by rank.

### studio

```ts
get studio(): Studio | undefined;
```

The studio this playlist belongs to, or undefined while it isn't known (yet).

### timing?

```ts
timing?: PlaylistTiming;
```

The plan of the playlist, as Unix timestamps (ms) and durations, and timers for how the show is going.

### tTimers

```ts
get tTimers(): TTimer[];
```

The t-timers of this playlist, sorted by index.

## Methods

### activateAdLibTesting()

```ts
activateAdLibTesting(rundown?): Promise<void>;
```

Starts AdLib testing: adds an AdLib testing segment to the rundown (the first one by default) and takes into it.
Sofie refuses it unless the playlist is active with nothing on air, and the studio allows AdLib testing.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `rundown?` | [`Rundown`](Rundown.md) \| `undefined` |

### activateOnAir()

```ts
activateOnAir(): Promise<void>;
```

Activates the playlist on air. Sofie refuses it while another playlist in the studio is active.

### activateRehearsal()

```ts
activateRehearsal(): Promise<void>;
```

Activates the playlist in rehearsal. Sofie refuses it while another playlist in the studio is active.

### clearSourceLayers()

```ts
clearSourceLayers(sourceLayers): Promise<void>;
```

Stops whatever plays on these source layers.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `sourceLayers` | [`SourceLayer`](SourceLayer.md)[] |

### deactivate()

```ts
deactivate(): Promise<void>;
```

Deactivates the playlist, taking it off air or out of rehearsal.

### moveNextPart()

```ts
moveNextPart(delta): Promise<void>;
```

Moves the next part by delta parts: negative moves back.
Nothing happens when that goes past the first or last part.
Sofie refuses it while the playlist isn't active, or has neither a current nor a next part.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `delta` | `number` |

### moveNextSegment()

```ts
moveNextSegment(delta, options?): Promise<void>;
```

Moves the next part to the segment delta segments away: negative moves back.
Nothing happens when that goes past the first or last segment.
Stays within the QuickLoop, unless ignoreQuickLoop is set.
Sofie refuses it while the playlist isn't active, or has neither a current nor a next part.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `delta` | `number` |
| `options?` | `Object` |

### reload()

```ts
reload(): Promise<void>;
```

Reloads the playlist's rundowns from their ingest source.

### reset()

```ts
reset(): Promise<void>;
```

Resets the playlist to its start, as if it never went on air.
Sofie refuses it while the playlist is active, unless resetting on air is enabled in its settings.

### take()

```ts
take(): Promise<void>;
```

Takes the next part on air.
Only from the part this client sees on air: if another take happened first, Sofie refuses this one instead of taking twice.

### toJSON()

```ts
toJSON(): PlaylistJSON;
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

