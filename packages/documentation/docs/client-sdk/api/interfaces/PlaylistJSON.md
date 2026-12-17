---
slug: /client-sdk/snapshots/playlist-json
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/playlist.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# PlaylistJSON

A playlist in a snapshot, in `ClientJSON.playlists`.
It contains its rundowns, layers, t-timers, global adLibs, AB sessions, packages and notifications.
Its studio and its current and next part are given by id.

## Extends

- [`Serialized`](../index.md#serialized)\<[`PlaylistData`](PlaylistData.md)\>

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-absessions"></a> `abSessions` | [`AbSessionJSON`](AbSessionJSON.md)[] | The AB sessions of this playlist. |
| <a id="property-activationstatus"></a> `activationStatus` | [`PlaylistActivationStatus`](../enumerations/PlaylistActivationStatus.md) | Whether this playlist is currently active or in rehearsal |
| <a id="property-additionalproperties"></a> `additionalProperties?` | `Object` | Fields the gateway sends beyond its schema. |
| <a id="property-currentpartinstanceid"></a> `currentPartInstanceId?` | `string` \| `null` | Instance id of the current part, if any |
| <a id="property-externalid"></a> `externalId` | `string` | Id normally sourced from the ingest system |
| <a id="property-globaladlibs"></a> `globalAdLibs` | [`AdLibJSON`](AdLibJSON.md)[] | The global adLibs of this playlist. |
| <a id="property-id"></a> `id` | `string` | Unique id of the playlist. |
| <a id="property-name"></a> `name` | `string` | The user defined playlist name |
| <a id="property-nextpartinstanceid"></a> `nextPartInstanceId?` | `string` \| `null` | Instance id of the next part, if any |
| <a id="property-notifications"></a> `notifications` | [`NotificationJSON`](NotificationJSON.md)[] | The notifications about this playlist. |
| <a id="property-outputlayers"></a> `outputLayers` | [`OutputLayerJSON`](OutputLayerJSON.md)[] | The output layers of this playlist. |
| <a id="property-packages"></a> `packages` | [`PackageJSON`](PackageJSON.md)[] | The packages of this playlist. |
| <a id="property-playoutstate"></a> `playoutState?` | `any` | Blueprint-defined playout state, used to expose arbitrary information about playout |
| <a id="property-publicdata"></a> `publicData?` | `any` | Optional arbitrary data |
| <a id="property-quickloop"></a> `quickLoop?` | \| \{ `locked`: `boolean`; `running`: `boolean`; `start?`: \{ `markerType`: `QuickLoopMarkerType`; `rundownId?`: `string`; `segmentId?`: `string`; `partId?`: `string`; `additionalProperties?`: \{ \[`key`: `string`\]: `any`; \}; \}; `end?`: \{ `markerType`: `QuickLoopMarkerType`; `rundownId?`: `string`; `segmentId?`: `string`; `partId?`: `string`; `additionalProperties?`: \{ \[`key`: `string`\]: `any`; \}; \}; `additionalProperties?`: \{ \[`key`: `string`\]: `any`; \}; \} \| `null` | Information about the current quickLoop, if any |
| <a id="property-rundowns"></a> `rundowns` | [`RundownJSON`](RundownJSON.md)[] | The rundowns of this playlist. |
| <a id="property-sourcelayers"></a> `sourceLayers` | [`SourceLayerJSON`](SourceLayerJSON.md)[] | The source layers of this playlist. |
| <a id="property-studioid"></a> `studioId?` | `string` | Id of the studio this playlist belongs to. |
| <a id="property-timing"></a> `timing?` | `Object` | The plan of the playlist, as Unix timestamps (ms) and durations, and timers for how the show is going. |
| <a id="property-ttimers"></a> `tTimers` | [`TTimerJSON`](TTimerJSON.md)[] | The t-timers of this playlist. |
