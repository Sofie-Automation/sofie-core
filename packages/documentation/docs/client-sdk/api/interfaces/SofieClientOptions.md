---
slug: /client-sdk/client/sofie-client-options
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/handlers/types.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# SofieClientOptions

The options of new SofieClient(): every one has a default, so new SofieClient() works locally.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-lsgapi"></a> `lsgAPI?` | [`LsgApiOptions`](LsgApiOptions.md) | Default: the LSG on localhost. |
| <a id="property-restapi"></a> `restAPI?` | [`RestApiOptions`](RestApiOptions.md) | Default: Sofie's REST API on localhost. |
| <a id="property-snapshot"></a> `snapshot?` | [`ClientJSON`](ClientJSON.md) | A snapshot to start from, instead of connecting to the LSG: the state then doesn't change. Actions still go to the REST API. See [Snapshots](https://sofie-automation.github.io/sofie-core/docs/next/client-sdk/snapshots). |
| <a id="property-track"></a> `track?` | `"all"` \| readonly [`EntityType`](../enumerations/EntityType.md)[] | The entity types the client keeps cached from the start, so plain reads of them always find their data. Other types are only fetched while something observes them (useSofie, client.watch). A type's ancestors are tracked along with it, so its entities are never held back waiting for a parent. Default: 'all' |
| <a id="property-untrackdelayms"></a> `untrackDelayMs?` | `number` | How long a type that isn't in track stays fetched after the last reaction stopped reading it. Keeps a remount or a route switch from dropping the data and fetching it again. Default: 5000 |
