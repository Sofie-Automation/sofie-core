---
slug: /client-sdk/snapshots/segment-data
displayed_sidebar: clientSdk
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/segment.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# SegmentData

The data fields of a segment.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-additionalproperties"></a> `additionalProperties?` | `Record`\<`string`, `any`\> | Fields the gateway sends beyond its schema. |
| <a id="property-externalid"></a> `externalId` | `string` | Id normally sourced from the ingest system |
| <a id="property-id"></a> `id` | `string` | Unique id of the segment. |
| <a id="property-identifier"></a> `identifier` | `string` | User-facing identifier from the source system |
| <a id="property-ishidden"></a> `isHidden` | `boolean` | Whether the segment is hidden |
| <a id="property-name"></a> `name` | `string` | Name of the segment |
| <a id="property-publicdata"></a> `publicData?` | `any` | Optional arbitrary data |
| <a id="property-rank"></a> `rank` | `number` | Rank for ordering |
| <a id="property-timing"></a> `timing` | [`SegmentTiming`](SegmentTiming.md) | The planned length of the segment, and timers for how it is going. |
