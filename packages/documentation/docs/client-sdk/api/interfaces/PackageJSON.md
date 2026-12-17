---
slug: /client-sdk/snapshots/package-json
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/package.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# PackageJSON

A package status in a snapshot, in its playlist's `packages`.
The piece or adLib that uses the package, and its part, segment and rundown, are given by id.

## Extends

- [`Serialized`](../index.md#serialized)\<[`PackageData`](PackageData.md)\>

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-id"></a> `id` | `string` | Unique id of the package. |
| <a id="property-packagename"></a> `packageName?` | `string` | Name of the package |
| <a id="property-partid"></a> `partId?` | `string` | Id of the part of the piece or adLib that uses this package. |
| <a id="property-pieceoradlibid"></a> `pieceOrAdLibId` | `string` | Id of the piece, piece instance or adLib that uses this package. |
| <a id="property-playlistid"></a> `playlistId` | `string` | Id of the playlist this package belongs to. |
| <a id="property-previewurl"></a> `previewUrl?` | `string` | URL where the preview can be accessed |
| <a id="property-rundownid"></a> `rundownId` | `string` | Id of the rundown of the piece or adLib that uses this package. |
| <a id="property-segmentid"></a> `segmentId?` | `string` | Id of the segment of the piece or adLib that uses this package. |
| <a id="property-status"></a> `status` | `PackageStatus` | Status: * `unknown` - status not determined (yet) * `ok` - no faults, can be played * `source_broken` - the source is present, but should not be played due to a technical malfunction (file is broken, camera robotics failed, REMOTE input is just bars, etc.) * `source_has_issues` - technically it can be played, but some issues with it were detected * `source_missing` - the source (file, live input) is missing and cannot be played * `source_not_ready` - can't be played for a non-technical reason (e.g. a placeholder clip with no content) * `source_not_set` - missing a file path * `source_unknown_state` - reported, but unrecognized state |
| <a id="property-thumbnailurl"></a> `thumbnailUrl?` | `string` | URL where the thumbnail can be accessed |
