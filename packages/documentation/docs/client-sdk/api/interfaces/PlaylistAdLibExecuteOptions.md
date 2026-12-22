---
slug: /client-sdk/options-and-types/playlist-ad-lib-execute-options
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/adLib.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# PlaylistAdLibExecuteOptions

How to execute a rundown or global adLib.

## Extends

- [`AdLibExecuteOptions`](AdLibExecuteOptions.md)

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-actiontype"></a> `actionType?` | `string` | One of the adLib's actionType names, for a particular variation of it. |
| <a id="property-options"></a> `options?` | `Record`\<`string`, `unknown`\> | Options for the adLib, following its optionsSchema. |
