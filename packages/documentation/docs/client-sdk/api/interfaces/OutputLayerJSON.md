---
slug: /client-sdk/snapshots/output-layer-json
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/outputLayer.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# OutputLayerJSON

An output layer in a snapshot, in its playlist's `outputLayers`. Its playlist and the source layers that feed it are given by id.

## Extends

- [`Serialized`](../index.md#serialized)\<[`OutputLayerData`](OutputLayerData.md)\>

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-id"></a> `id` | `string` | Unique id of the output layer. |
| <a id="property-isflattened"></a> `isFlattened` | `boolean` | Whether the output layer is flattened |
| <a id="property-ispgm"></a> `isPGM` | `boolean` | Whether PGM treatment should be in effect |
| <a id="property-name"></a> `name` | `string` | User-presentable name of the output layer |
| <a id="property-playlistid"></a> `playlistId` | `string` | Id of the playlist this layer belongs to. |
| <a id="property-sourcelayerids"></a> `sourceLayerIds` | `string`[] | The set of sourceLayer ids that feed this output layer |
