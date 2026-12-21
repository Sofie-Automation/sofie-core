---
slug: /client-sdk/snapshots
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/docs/snapshots.md
---

<!-- Generated from packages/client-sdk/docs/snapshots.md: edit it there, never here. -->

# Snapshots

A snapshot is a copy of everything a client has loaded, saved as JSON.
A new client started from a snapshot has the same state, without a connection to Sofie.

Snapshots are useful for building a UI without a running Sofie, for reproducing a bug in a specific show state, and for giving tests and demos realistic data.

## Taking a snapshot

The client works with `JSON.stringify`:

```ts
import { writeFileSync } from 'node:fs'

client.on('clientReady', () => {
	writeFileSync('snapshot.json', JSON.stringify(client))
})
```

`client.toJSON()` returns the same data as an object.
Each structure, such as a playlist, also has a `toJSON()` method for a snapshot of only that structure.

## Loading a snapshot

```ts
import { readFileSync } from 'node:fs'
import { SofieClient } from '@sofie-automation/client-sdk'

const snapshot = JSON.parse(readFileSync('snapshot.json', 'utf8'))
const client = new SofieClient({ snapshot })

client.on('clientReady', () => {
	console.log(client.playlists.active?.currentPart?.name)
})
```

A client with a snapshot reads its state from the snapshot instead of the Live Status Gateway, so the state doesn't change after loading.
Getters, `watch`, `useSofie` and the `track` option work the same as on a connected client.

Actions such as `take()` are still sent to Sofie's REST API.
A custom `fetch` in the `restAPI` option can handle them instead.

## Contents

A snapshot follows the structure of the show.
A playlist contains its rundowns, a rundown its segments, and so on down to the pieces.
References to anything outside a structure, such as a piece's source layer, are stored as ids.

<!-- prettier-ignore -->
```json
{
  "studios": [{ "id": "studio0", "name": "Studio 1" }],
  "playlists": [
    {
      "id": "playlist0",
      "name": "Evening news",
      "studioId": "studio0",
      "rundowns": [
        {
          "id": "rundown0",
          "playlistId": "playlist0",
          "segments": [
            {
              "id": "segment0",
              "rundownId": "rundown0",
              "parts": [
                {
                  "id": "part0",
                  "segmentId": "segment0",
                  "pieces": [{ "id": "part0:piece0", "pieceId": "piece0", "partId": "part0", "sourceLayerId": "camera" }]
                }
              ]
            }
          ]
        }
      ],
      "sourceLayers": [{ "id": "camera", "playlistId": "playlist0", "name": "Camera" }]
    }
  ],
  "buckets": [],
  "notifications": []
}
```

The example shows only a few fields; a real snapshot contains all of them.

| Structure | Contains                                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------------------------- |
| Playlist  | `rundowns`, `sourceLayers`, `outputLayers`, `tTimers`, `globalAdLibs`, `abSessions`, `packages`, `notifications` |
| Rundown   | `segments`, `notifications`                                                                                      |
| Segment   | `parts`, `notifications`                                                                                         |
| Part      | `pieces`, `adLibs`, `notifications`                                                                              |
| Piece     | `notifications`                                                                                                  |
| Bucket    | `adLibs`                                                                                                         |

Studios, playlists and buckets are at the top level, together with notifications about structures the client had not loaded.

### Timers

Timers are stored in the form Sofie sends them, not as a value.
A running timer stores the time it reaches zero (`zeroTime`); a paused timer stores the value it holds (`duration`).

Running timers therefore keep counting after a snapshot is loaded.
Fake timers in a test runner can freeze them at the moment the snapshot was taken.

## Types

Each structure has a matching snapshot type, such as `PieceJSON`, and a whole snapshot is a `ClientJSON`.
These types are listed under Snapshots in the sidebar.
