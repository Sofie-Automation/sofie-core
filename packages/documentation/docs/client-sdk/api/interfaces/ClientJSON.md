---
slug: /client-sdk/snapshots/client-json
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/client/index.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# ClientJSON

A snapshot: everything a client has loaded, as `client.toJSON()` and `JSON.stringify(client)` write it.
It holds the structures no other structure contains, each with everything inside it.
Every id in it refers to a structure in the same snapshot. See [Snapshots](https://sofie-automation.github.io/sofie-core/docs/next/client-sdk/snapshots).

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-buckets"></a> `buckets` | [`BucketJSON`](BucketJSON.md)[] | Every bucket, with its adLibs. |
| <a id="property-notifications"></a> `notifications` | [`NotificationJSON`](NotificationJSON.md)[] | The notifications whose target isn't cached, so no structure contains them. |
| <a id="property-playlists"></a> `playlists` | [`PlaylistJSON`](PlaylistJSON.md)[] | Every playlist, with everything in it. |
| <a id="property-studios"></a> `studios` | [`StudioJSON`](StudioJSON.md)[] | Every studio. |
