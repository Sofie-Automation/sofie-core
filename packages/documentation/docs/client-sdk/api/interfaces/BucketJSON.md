---
slug: /client-sdk/snapshots/bucket-json
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/bucket.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# BucketJSON

A bucket in a snapshot, in `ClientJSON.buckets`, with its adLibs.

## Extends

- [`Serialized`](../index.md#serialized)\<[`BucketData`](BucketData.md)\>

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-adlibs"></a> `adLibs` | [`AdLibJSON`](AdLibJSON.md)[] | The adLibs in this bucket. |
| <a id="property-id"></a> `id` | `string` | Unique id of the bucket. |
| <a id="property-name"></a> `name` | `string` | The user defined bucket name |
