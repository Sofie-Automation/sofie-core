---
slug: /client-sdk/snapshots/playlist-data
displayed_sidebar: clientSdk
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/playlist.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# PlaylistData

The data fields of a playlist.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-activationstatus"></a> `activationStatus` | [`PlaylistActivationStatus`](../enumerations/PlaylistActivationStatus.md) | Whether this playlist is currently active or in rehearsal |
| <a id="property-additionalproperties"></a> `additionalProperties?` | `Record`\<`string`, `any`\> | Fields the gateway sends beyond its schema. |
| <a id="property-externalid"></a> `externalId` | `string` | Id normally sourced from the ingest system |
| <a id="property-id"></a> `id` | `string` | Unique id of the playlist. |
| <a id="property-name"></a> `name` | `string` | The user defined playlist name |
| <a id="property-playoutstate"></a> `playoutState?` | `any` | Blueprint-defined playout state, used to expose arbitrary information about playout |
| <a id="property-publicdata"></a> `publicData?` | `any` | Optional arbitrary data |
| <a id="property-quickloop"></a> `quickLoop?` | `ActivePlaylistQuickLoop` \| `null` | Information about the current quickLoop, if any |
| <a id="property-timing"></a> `timing?` | [`PlaylistTiming`](PlaylistTiming.md) | The plan of the playlist, as Unix timestamps (ms) and durations, and timers for how the show is going. |
