---
slug: /client-sdk/structures/package
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/package.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# Package

The status of a media package a piece or adLib uses.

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

### packageName?

```ts
packageName?: string;
```

Name of the package

### part

```ts
get part(): Part | undefined;
```

The part of the piece or adLib, or undefined if it has none (or it isn't known yet).

### partId?

```ts
partId?: string;
```

Id of the Part that a Piece (or AdLib) expecting this package belongs to. It could be an Id of a Part from the Active Playlist topic, or a Part not exposed otherwise by the LSG.

### pieceOrAdLib

```ts
get pieceOrAdLib(): Piece | AdLib | undefined;
```

The piece or adLib that uses this package, or undefined while it isn't known (yet).

### pieceOrAdLibId

```ts
pieceOrAdLibId: string;
```

Id of the Piece or AdLib that expects this package. It could be an Id of a Piece from the Active Pieces and Active Playlist topics, or an Id of an AdLib from the AdLibs topic. It could also be an Id of a Piece not exposed otherwise by the LSG, but still relevant, e.g. to summarize the status of packages within a specific Part/Segment.

### playlist

```ts
get playlist(): Playlist | undefined;
```

The playlist this package belongs to, or undefined while it isn't known (yet).

### playlistId

```ts
playlistId: string;
```

Id of the playlist this package belongs to.

### previewUrl?

```ts
previewUrl?: string;
```

URL where the preview can be accessed

### rundown

```ts
get rundown(): Rundown | undefined;
```

The rundown of the piece or adLib, or undefined while it isn't known (yet).

### rundownId

```ts
rundownId: string;
```

Id of the Rundown that a Piece (or AdLib) expecting this package belongs to

### segment

```ts
get segment(): Segment | undefined;
```

The segment of the piece or adLib, or undefined if it has none (or it isn't known yet).

### segmentId?

```ts
segmentId?: string;
```

Id of the Segment that a Piece (or AdLib) expecting this package belongs to

### status

```ts
status: PackageStatus;
```

Status:
* `unknown` - status not determined (yet)
* `ok` - no faults, can be played
* `source_broken` - the source is present, but should not be played due to a technical malfunction (file is broken, camera robotics failed, REMOTE input is just bars, etc.)
* `source_has_issues` - technically it can be played, but some issues with it were detected
* `source_missing` - the source (file, live input) is missing and cannot be played
* `source_not_ready` - can't be played for a non-technical reason (e.g. a placeholder clip with no content)
* `source_not_set` - missing a file path
* `source_unknown_state` - reported, but unrecognized state

### thumbnailUrl?

```ts
thumbnailUrl?: string;
```

URL where the thumbnail can be accessed

## Methods

### watch()

```ts
watch<V>(selector, listener): Unsubscribe;
```

Calls the listener whenever the selected value of this structure changes, as client.watch does.
Stops by itself once the structure is deleted.

#### Type Parameters

| Type Parameter |
| :------ |
| <a id="type-parameter-v"></a> `V` |

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `selector` | `Object` |
| `listener` | `Object` |

