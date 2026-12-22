---
slug: /client-sdk/structures/package
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/package.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# Package

The status of a media package a piece or adLib uses.

## Implements

- [`PackageData`](../interfaces/PackageData.md)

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

### pieceOrAdLib

```ts
get pieceOrAdLib(): Piece | AdLib | undefined;
```

The piece or adLib that uses this package, or undefined while it isn't known (yet).

### playlist

```ts
get playlist(): Playlist | undefined;
```

The playlist this package belongs to, or undefined while it isn't known (yet).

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

### segment

```ts
get segment(): Segment | undefined;
```

The segment of the piece or adLib, or undefined if it has none (or it isn't known yet).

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

### toJSON()

```ts
toJSON(): PackageJSON;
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

