---
slug: /client-sdk/overview
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/index.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# @sofie-automation/client-sdk

## Enumerations

| Enumeration | Description |
| :------ | :------ |
| [ActivePlaylistTimingMode](enumerations/ActivePlaylistTimingMode.md) | Timing mode for the playlist. |
| [EntityType](enumerations/EntityType.md) | The kinds of data the client keeps, e.g. for the track option. |
| [NotificationDisplayTarget](enumerations/NotificationDisplayTarget.md) | A place where a notification is intended to be displayed |
| [NotificationSeverity](enumerations/NotificationSeverity.md) | Severity level of the notification. |
| [NotificationTargetType](enumerations/NotificationTargetType.md) | Possible NotificationTarget types |
| [PlaylistActivationStatus](enumerations/PlaylistActivationStatus.md) | Whether this playlist is currently active or in rehearsal |
| [ResolvedPartState](enumerations/ResolvedPartState.md) | Set only for the current or next part |
| [SegmentCountdownType](enumerations/SegmentCountdownType.md) | Countdown type within the segment. Absent when unset, in which case Sofie uses `part_expected_duration`, or when this API version does not know the type. |

## Classes

| Class | Description |
| :------ | :------ |
| [AbSession](classes/AbSession.md) | An AB playback session of the active playlist, with the player it got. Only sessions of pieces on air are known for now. |
| [AbSessionManager](classes/AbSessionManager.md) | Holds the AB sessions of the pieces on air: read them with get and all. |
| [AdLib](classes/AdLib.md) | A rundown, global or bucket adLib: they look the same, and differ in where they live and how they're executed. Every adLib is one of RundownAdLib, GlobalAdLib or BucketAdLib. |
| [AdLibManager](classes/AdLibManager.md) | Rundown, global and bucket adLibs: each is linked below its part, its playlist or its bucket. |
| [Bucket](classes/Bucket.md) | A bucket of adLibs in a studio, kept outside any rundown, for the operator to run any time. |
| [BucketAdLib](classes/BucketAdLib.md) | An adLib in a bucket. A bucket isn't part of any playlist, so it runs in the active one unless told otherwise. |
| [BucketManager](classes/BucketManager.md) | Holds the buckets: read them with get and all, and add one with create. |
| [GlobalAdLib](classes/GlobalAdLib.md) | An adLib of the whole playlist. |
| [Notification](classes/Notification.md) | A message from Sofie, like a missing media file, about a rundown, playlist, segment, part or piece. |
| [NotificationManager](classes/NotificationManager.md) | Holds the active notifications: read them with get and all. |
| [OutputLayer](classes/OutputLayer.md) | An output layer of the playlist: where pieces end up, like the program output. |
| [OutputLayerManager](classes/OutputLayerManager.md) | Holds the active playlist's output layers: read them with get and all. |
| [Package](classes/Package.md) | The status of a media package a piece or adLib uses. |
| [PackageManager](classes/PackageManager.md) | Holds the packages the active playlist expects: read them with get and all. |
| [Part](classes/Part.md) | A part of a segment: what is taken on air, one after another, with its pieces. |
| [PartManager](classes/PartManager.md) | Holds the active playlist's parts: read them with get and all. |
| [Piece](classes/Piece.md) | A piece of a part: one item that plays while the part is on air, like a camera, a clip or a graphic. |
| [PieceManager](classes/PieceManager.md) | Holds the active playlist's pieces: read them with get and all. |
| [Playlist](classes/Playlist.md) | A playlist: the rundowns that are run as one show, and the actions that run it, like take. |
| [PlaylistManager](classes/PlaylistManager.md) | Holds the playlists: read them with get and all, and the active one with active. |
| [Rundown](classes/Rundown.md) | A rundown of a playlist, made of segments. |
| [RundownAdLib](classes/RundownAdLib.md) | An adLib of a part in a rundown. |
| [RundownManager](classes/RundownManager.md) | Holds the active playlist's rundowns: read them with get and all. |
| [Segment](classes/Segment.md) | A segment of a rundown, made of parts: usually one story of the show. |
| [SegmentManager](classes/SegmentManager.md) | Holds the active playlist's segments: read them with get and all. |
| [SofieActionError](classes/SofieActionError.md) | Thrown by every action when Sofie refuses it or can't be reached. |
| [SofieClient](classes/SofieClient.md) | The client for one Sofie system: its live state through the Live Status Gateway, and its actions through the REST API. Read the state through the managers, like client.playlists, and follow it with on or watch. |
| [SourceLayer](classes/SourceLayer.md) | A source layer of the playlist: the kind of content a piece is, like a camera or a graphic. |
| [SourceLayerManager](classes/SourceLayerManager.md) | Holds the active playlist's source layers: read them with get and all. |
| [Studio](classes/Studio.md) | A studio: the room Sofie runs, with its playlists. |
| [StudioManager](classes/StudioManager.md) | Holds the studios: read them with get and all. |
| [Timer](classes/Timer.md) | A timer from Sofie, read against the local clock. Sofie only sends a new state when the timer changes course, so its value moves with time on its own. |
| [TTimer](classes/TTimer.md) | One of the three t-timers of a playlist: a clock the show is run by, counting up or down. |
| [TTimerManager](classes/TTimerManager.md) | Holds the active playlist's t-timers: read them with get and all. |

## Interfaces

| Interface | Description |
| :------ | :------ |
| [AbSessionData](interfaces/AbSessionData.md) | The data fields of an AB session. |
| [AbSessionJSON](interfaces/AbSessionJSON.md) | An AB session in a snapshot, in its playlist's `abSessions`. Its playlist is given by id. |
| [AdLibData](interfaces/AdLibData.md) | The data fields of an adLib. |
| [AdLibExecuteOptions](interfaces/AdLibExecuteOptions.md) | How to execute an adLib. |
| [AdLibJSON](interfaces/AdLibJSON.md) | An adLib in a snapshot, in its part's `adLibs`, its playlist's `globalAdLibs` or its bucket's `adLibs`. `parentRef` gives that part, playlist or bucket by id. |
| [BucketAdLibImport](interfaces/BucketAdLibImport.md) | An adLib to import into a bucket. The blueprints of the show style turn the payload into the adLib. |
| [BucketData](interfaces/BucketData.md) | The data fields of a bucket. |
| [BucketJSON](interfaces/BucketJSON.md) | A bucket in a snapshot, in `ClientJSON.buckets`, with its adLibs. |
| [ClientEvents](interfaces/ClientEvents.md) | The events the SofieClient emits, with the arguments their listeners get. |
| [ClientJSON](interfaces/ClientJSON.md) | A snapshot: everything a client has loaded, as `client.toJSON()` and `JSON.stringify(client)` write it. It holds the structures no other structure contains, each with everything inside it. Every id in it refers to a structure in the same snapshot. See [Snapshots](https://sofie-automation.github.io/sofie-core/docs/next/client-sdk/snapshots). |
| [ClientListenOptions](interfaces/ListenOptions.md#clientlistenoptions) | Options for adding a listener to the SofieClient. |
| [ClientUnlistenOptions](interfaces/ListenOptions.md#clientunlistenoptions) | Options for removing a listener from the SofieClient. |
| [ListenOptions](interfaces/ListenOptions.md) | Options for registering a listener. |
| [LsgApiOptions](interfaces/LsgApiOptions.md) | Where and how the client reaches the Live Status Gateway, for live state. |
| [LsgWebSocket](interfaces/LsgWebSocket.md) | The parts of a WebSocket the client uses. The global WebSocket and the `ws` package's both fit it. |
| [NotificationData](interfaces/NotificationData.md) | The data fields of a notification. |
| [NotificationJSON](interfaces/NotificationJSON.md) | A notification in a snapshot, in the `notifications` of the structure it is about. When that structure wasn't loaded, it is in `ClientJSON.notifications` instead. `relatedTo` gives the structure by type and ids. |
| [OutputLayerData](interfaces/OutputLayerData.md) | The data fields of an output layer. |
| [OutputLayerJSON](interfaces/OutputLayerJSON.md) | An output layer in a snapshot, in its playlist's `outputLayers`. Its playlist and the source layers that feed it are given by id. |
| [PackageData](interfaces/PackageData.md) | The data fields of a package. |
| [PackageJSON](interfaces/PackageJSON.md) | A package status in a snapshot, in its playlist's `packages`. The piece or adLib that uses the package, and its part, segment and rundown, are given by id. |
| [PartData](interfaces/PartData.md) | The data fields of a part. |
| [PartJSON](interfaces/PartJSON.md) | A part in a snapshot, in its segment's `parts`, with its pieces, adLibs and notifications. Its segment is given by id. |
| [PartTiming](interfaces/PartTiming.md) | The timing of a part: where it falls in the playout, its lengths, and timers for how it is going. Times are Unix timestamps and durations are in milliseconds. |
| [PieceData](interfaces/PieceData.md) | The data fields of a piece. |
| [PieceJSON](interfaces/PieceJSON.md) | A piece in a snapshot, in its part's `pieces`, with its notifications. Its part, source layer and output layer are given by id. |
| [PieceTiming](interfaces/PieceTiming.md) | The timing of a piece, relative to the start of its part, and timers for how it is going. Durations in milliseconds. |
| [PlaylistAdLibExecuteOptions](interfaces/PlaylistAdLibExecuteOptions.md) | How to execute a rundown or global adLib. |
| [PlaylistData](interfaces/PlaylistData.md) | The data fields of a playlist. |
| [PlaylistJSON](interfaces/PlaylistJSON.md) | A playlist in a snapshot, in `ClientJSON.playlists`. It contains its rundowns, layers, t-timers, global adLibs, AB sessions, packages and notifications. Its studio and its current and next part are given by id. |
| [PlaylistTiming](interfaces/PlaylistTiming.md) | The timing of a playlist: its plan, as Unix timestamps and durations in milliseconds, and timers for how the show is going. |
| [RestApiOptions](interfaces/RestApiOptions.md) | Where and how the client reaches Sofie's REST API, for actions. |
| [RundownData](interfaces/RundownData.md) | The data fields of a rundown. |
| [RundownJSON](interfaces/RundownJSON.md) | A rundown in a snapshot, in its playlist's `rundowns`, with its segments and notifications. Its playlist is given by id. |
| [SegmentData](interfaces/SegmentData.md) | The data fields of a segment. |
| [SegmentJSON](interfaces/SegmentJSON.md) | A segment in a snapshot, in its rundown's `segments`, with its parts and notifications. Its rundown is given by id. |
| [SegmentTiming](interfaces/SegmentTiming.md) | The timing of a segment: its planned length, and timers for how it is going. Durations in milliseconds. |
| [SofieClientOptions](interfaces/SofieClientOptions.md) | The options of new SofieClient(): every one has a default, so new SofieClient() works locally. |
| [SourceLayerData](interfaces/SourceLayerData.md) | The data fields of a source layer. |
| [SourceLayerJSON](interfaces/SourceLayerJSON.md) | A source layer in a snapshot, in its playlist's `sourceLayers`. Its playlist is given by id. |
| [StudioData](interfaces/StudioData.md) | The data fields of a studio. |
| [StudioJSON](interfaces/StudioJSON.md) | A studio in a snapshot, in `ClientJSON.studios`. Playlists refer to it by `studioId`. |
| [TTimerData](interfaces/TTimerData.md) | The data fields of a t-timer. |
| [TTimerJSON](interfaces/TTimerJSON.md) | A t-timer in a snapshot, in its playlist's `tTimers`. Its playlist and its anchor part are given by id. |

## Type Aliases

### Serialized

```ts
type Serialized<T> = 0 extends 1 & T ? T : T extends object ? R : T extends infer U[] ? Serialized<U>[] : T extends object ? { [K in keyof T]: Serialized<T[K]> } : T;
```

A structure's data as toJSON writes it: every value with a toJSON method becomes what that returns, as in JSON.stringify.

#### Type Parameters

| Type Parameter |
| :------ |
| <a id="type-parameter-t"></a> `T` |

### TimerState

```ts
type TimerState = TimerStateRunning | TimerStatePaused;
```

A timer as Sofie sends it: running towards a zero time, or paused at a duration.

## Variables

### PACKAGE\_NAME

```ts
const PACKAGE_NAME: "@sofie-automation/client-sdk" = '@sofie-automation/client-sdk';
```

This package's npm name.

## Functions

### SofieProvider()

```ts
function SofieProvider(): ReactNode;
```

Makes a client available to the hooks of every component below it.
Imported from `@sofie-automation/client-sdk/react`.

### useSofie()

#### Call Signature

```ts
function useSofie<T>(structure): T;
```

Watches a structure, and re-renders when a field the component read from it during render changes.
Getters count as fields, so reading `segment.parts` re-renders when parts are added, removed or reordered.
Imported from `@sofie-automation/client-sdk/react`.

##### Type Parameters

| Type Parameter |
| :------ |
| <a id="type-parameter-t-1"></a> `T` *extends* `Base`\<`any`, `object`\> |

##### Parameters

| Parameter | Type |
| :------ | :------ |
| `structure` | `T` |

#### Call Signature

```ts
function useSofie<T>(selector): T;
```

Selects a value from the client of the nearest SofieProvider, and re-renders only when that value changes.
Only the fields the selector reads are watched, so a change anywhere else doesn't run it again.
Arrays and plain objects are compared one level deep, so a selector can return a list of structures or the fields a component shows.
Imported from `@sofie-automation/client-sdk/react`.

##### Type Parameters

| Type Parameter |
| :------ |
| <a id="type-parameter-t-2"></a> `T` |

##### Parameters

| Parameter | Type |
| :------ | :------ |
| `selector` | `Object` |

### useSofieClient()

```ts
function useSofieClient(): SofieClient;
```

The client of the nearest SofieProvider.
Imported from `@sofie-automation/client-sdk/react`.

