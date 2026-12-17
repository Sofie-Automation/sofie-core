---
slug: /client-sdk/snapshots/ab-session-json
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/abSession.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# AbSessionJSON

An AB session in a snapshot, in its playlist's `abSessions`. Its playlist is given by id.

## Extends

- [`Serialized`](../index.md#serialized)\<[`AbSessionData`](AbSessionData.md)\>

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-id"></a> `id` | `string` | Unique id of the AB session. |
| <a id="property-playerid"></a> `playerId` | `string` \| `number` | The assigned player ID |
| <a id="property-playlistid"></a> `playlistId` | `string` | Id of the playlist this session belongs to. |
| <a id="property-poolname"></a> `poolName` | `string` | The name of the AB Pool this session is for |
| <a id="property-sessionname"></a> `sessionName` | `string` | Name of the session |
