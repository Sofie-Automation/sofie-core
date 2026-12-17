---
slug: /client-sdk/snapshots/source-layer-json
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/sourceLayer.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# SourceLayerJSON

A source layer in a snapshot, in its playlist's `sourceLayers`. Its playlist is given by id.

## Extends

- [`Serialized`](../index.md#serialized)\<[`SourceLayerData`](SourceLayerData.md)\>

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-abbreviation"></a> `abbreviation` | `string` | Abbreviation for display |
| <a id="property-id"></a> `id` | `string` | Unique id of the source layer. |
| <a id="property-ishidden"></a> `isHidden` | `boolean` | Whether the source layer is hidden in the UI |
| <a id="property-name"></a> `name` | `string` | User-presentable name of the source layer |
| <a id="property-playlistid"></a> `playlistId` | `string` | Id of the playlist this layer belongs to. |
| <a id="property-rank"></a> `rank` | `number` | Rank for ordering |
| <a id="property-type"></a> `type` | `number` | Source layer content type (numeric enum) |
