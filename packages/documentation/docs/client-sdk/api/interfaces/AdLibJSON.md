---
slug: /client-sdk/snapshots/ad-lib-json
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/adLib.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# AdLibJSON

An adLib in a snapshot, in its part's `adLibs`, its playlist's `globalAdLibs` or its bucket's `adLibs`.
`parentRef` gives that part, playlist or bucket by id.

## Extends

- [`Serialized`](../index.md#serialized)\<[`AdLibData`](AdLibData.md)\>

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-actiontype"></a> `actionType` | `object`[] | The available action type names that can be used to modify the execution of the AdLib |
| <a id="property-additionalproperties"></a> `additionalProperties?` | `Object` | Fields the gateway sends beyond its schema. |
| <a id="property-externalid"></a> `externalId?` | `string` | Only bucket adLibs carry it. |
| <a id="property-id"></a> `id` | `string` | Unique id of the adLib. |
| <a id="property-name"></a> `name` | `string` | The user defined AdLib name |
| <a id="property-optionsschema"></a> `optionsSchema?` | `string` | JSON schema definition of the adLib properties that can be modified using the adLibOptions property in executeAdLib |
| <a id="property-order"></a> `order` | `number` | Its place among the adLibs of its part, playlist or bucket, in the order Sofie shows them. |
| <a id="property-outputlayer"></a> `outputLayer?` | `string` | The name of the output layer. |
| <a id="property-parentref"></a> `parentRef` | `Object` | What this adLib belongs to: a part (rundown adLib), a playlist (global adLib) or a bucket. |
| <a id="property-publicdata"></a> `publicData?` | `any` | Optional arbitrary data |
| <a id="property-rank"></a> `rank?` | `number` | The rank the blueprint gave it among the adLibs of its part, playlist or bucket. An adLib action can have none. |
| <a id="property-sourcelayer"></a> `sourceLayer` | `string` | The name of the source layer. |
| <a id="property-tags"></a> `tags?` | `string`[] | Tags attached to this AdLib |
