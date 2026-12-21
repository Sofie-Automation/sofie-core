---
slug: /client-sdk/snapshots/segment-json
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/segment.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# SegmentJSON

A segment in a snapshot, in its rundown's `segments`, with its parts and notifications. Its rundown is given by id.

## Extends

- [`Serialized`](../index.md#serialized)\<[`SegmentData`](SegmentData.md)\>

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-additionalproperties"></a> `additionalProperties?` | `Object` | Fields the gateway sends beyond its schema. |
| <a id="property-externalid"></a> `externalId` | `string` | Id normally sourced from the ingest system |
| <a id="property-id"></a> `id` | `string` | Unique id of the segment. |
| <a id="property-identifier"></a> `identifier` | `string` | User-facing identifier from the source system |
| <a id="property-ishidden"></a> `isHidden` | `boolean` | Whether the segment is hidden |
| <a id="property-name"></a> `name` | `string` | Name of the segment |
| <a id="property-notifications"></a> `notifications` | [`NotificationJSON`](NotificationJSON.md)[] | The notifications about this segment. |
| <a id="property-parts"></a> `parts` | [`PartJSON`](PartJSON.md)[] | The parts of this segment. |
| <a id="property-publicdata"></a> `publicData?` | `any` | Optional arbitrary data |
| <a id="property-rank"></a> `rank` | `number` | Rank for ordering |
| <a id="property-rundownid"></a> `rundownId` | `string` | Id of the rundown this segment belongs to. |
| <a id="property-timing"></a> `timing` | `Object` | The planned length of the segment, and timers for how it is going. |
