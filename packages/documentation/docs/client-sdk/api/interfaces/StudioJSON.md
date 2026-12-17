---
slug: /client-sdk/snapshots/studio-json
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/studio.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# StudioJSON

A studio in a snapshot, in `ClientJSON.studios`. Playlists refer to it by `studioId`.

## Extends

- [`Serialized`](../index.md#serialized)\<[`StudioData`](StudioData.md)\>

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-additionalproperties"></a> `additionalProperties?` | `Object` | Fields the gateway sends beyond its schema. |
| <a id="property-id"></a> `id` | `string` | Unique id of the studio. |
| <a id="property-name"></a> `name` | `string` | User-presentable name for the studio installation |
