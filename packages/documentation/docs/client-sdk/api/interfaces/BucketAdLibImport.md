---
slug: /client-sdk/options-and-types/bucket-ad-lib-import
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/bucket.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# BucketAdLibImport

An adLib to import into a bucket. The blueprints of the show style turn the payload into the adLib.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-externalid"></a> `externalId` | `string` | Unique within the bucket: importing the same externalId again replaces that adLib. |
| <a id="property-name"></a> `name` | `string` | The adLib's name, as shown in the bucket. |
| <a id="property-payload"></a> `payload?` | `unknown` | The data the blueprints turn into the adLib, read as payloadType says. |
| <a id="property-payloadtype"></a> `payloadType` | `string` | A hint for the blueprints on how to read the payload. |
| <a id="property-showstylebaseid"></a> `showStyleBaseId` | `string` | The show style whose blueprints process the payload. |
