---
slug: /client-sdk/snapshots/rundown-json
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/rundown.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# RundownJSON

A rundown in a snapshot, in its playlist's `rundowns`, with its segments and notifications. Its playlist is given by id.

## Extends

- [`Serialized`](../index.md#serialized)\<[`RundownData`](RundownData.md)\>

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-description"></a> `description?` | `string` | Optional description |
| <a id="property-externalid"></a> `externalId` | `string` | Id normally sourced from the ingest system |
| <a id="property-id"></a> `id` | `string` | Unique id of the rundown. |
| <a id="property-name"></a> `name` | `string` | User-presentable name of the rundown |
| <a id="property-notifications"></a> `notifications` | [`NotificationJSON`](NotificationJSON.md)[] | The notifications about this rundown. |
| <a id="property-playlistid"></a> `playlistId` | `string` | Id of the playlist this rundown belongs to. |
| <a id="property-publicdata"></a> `publicData?` | `any` | Optional arbitrary data |
| <a id="property-rank"></a> `rank` | `number` | Rank for ordering |
| <a id="property-segments"></a> `segments` | [`SegmentJSON`](SegmentJSON.md)[] | The segments of this rundown. |
