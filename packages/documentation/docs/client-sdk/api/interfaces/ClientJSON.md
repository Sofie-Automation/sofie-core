---
slug: /client-sdk/snapshots/client-json
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/client/index.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# ClientJSON

Everything the client has cached, as toJSON writes it: the structures nobody contains, with everything in them.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-buckets"></a> `buckets` | [`BucketJSON`](BucketJSON.md)[] | Every bucket, with its adLibs. |
| <a id="property-notifications"></a> `notifications` | [`NotificationJSON`](NotificationJSON.md)[] | The notifications whose target isn't cached, so no structure contains them. |
| <a id="property-playlists"></a> `playlists` | [`PlaylistJSON`](PlaylistJSON.md)[] | Every playlist, with everything in it. |
| <a id="property-studios"></a> `studios` | [`StudioJSON`](StudioJSON.md)[] | Every studio. |
