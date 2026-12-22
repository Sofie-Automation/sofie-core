---
slug: /client-sdk/snapshots/piece-data
displayed_sidebar: clientSdk
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/piece.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# PieceData

The data fields of a piece.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-absessions"></a> `abSessions?` | `AbSessionAssignment`[] | Optional AB playback session assignments for this piece |
| <a id="property-createdbyadlib"></a> `createdByAdLib` | `boolean` | Whether this piece was created by an adlib |
| <a id="property-externalid"></a> `externalId` | `string` | Id normally sourced from the ingest system |
| <a id="property-id"></a> `id` | `string` | Unique id of the piece in this part: the part id and the piece id. A piece that spans parts, such as an infinite, is a separate piece in each of them. |
| <a id="property-instanceid"></a> `instanceId?` | `string` | Unique id of the piece instance |
| <a id="property-invalid"></a> `invalid` | `boolean` | Whether this piece is invalid and should be ignored |
| <a id="property-isactive"></a> `isActive` | `boolean` | Whether the piece is on air. |
| <a id="property-name"></a> `name` | `string` | User-facing name of the piece |
| <a id="property-pieceid"></a> `pieceId` | `string` | Id of the piece in Sofie, the same in every part it spans. |
| <a id="property-priority"></a> `priority` | `number` | Priority of the piece |
| <a id="property-publicdata"></a> `publicData?` | `any` | Optional arbitrary data |
| <a id="property-tags"></a> `tags?` | `string`[] | Optional tags attached to this piece |
| <a id="property-timing"></a> `timing` | [`PieceTiming`](PieceTiming.md) | Where the piece sits in its part. |
