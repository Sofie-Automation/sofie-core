---
slug: /client-sdk/snapshots/part-data
displayed_sidebar: clientSdk
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/part.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# PartData

The data fields of a part.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-additionalproperties"></a> `additionalProperties?` | `Record`\<`string`, `any`\> | Fields the gateway sends beyond its schema. |
| <a id="property-autonext"></a> `autoNext?` | `boolean` | If this part will progress to the next automatically |
| <a id="property-createdbyadlib"></a> `createdByAdLib` | `boolean` | Whether this part was created by an adlib |
| <a id="property-externalid"></a> `externalId` | `string` | Id normally sourced from the ingest system |
| <a id="property-floated"></a> `floated` | `boolean` | Whether this part is floated and cannot be taken/nexted |
| <a id="property-id"></a> `id` | `string` | Unique id of the part. |
| <a id="property-instanceid"></a> `instanceId` | `string` | Unique id of the part instance |
| <a id="property-invalid"></a> `invalid` | `boolean` | Whether this part is invalid and should not be taken |
| <a id="property-invalidreason"></a> `invalidReason?` | `PartInvalidReason` | Optional explanation for why the part is invalid |
| <a id="property-name"></a> `name` | `string` | User-presentable name of the part |
| <a id="property-publicdata"></a> `publicData?` | `any` | Optional arbitrary data |
| <a id="property-rank"></a> `rank` | `number` | Rank for ordering |
| <a id="property-state"></a> `state?` | [`ResolvedPartState`](../enumerations/ResolvedPartState.md) | Set only for the current or next part |
| <a id="property-timing"></a> `timing` | [`PartTiming`](PartTiming.md) | Where the part falls in the playout, its lengths, and timers for how it is going. |
| <a id="property-untimed"></a> `untimed` | `boolean` | Whether this part is excluded from normal timing calculations |
