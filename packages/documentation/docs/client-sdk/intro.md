---
sidebar_label: Introduction
sidebar_position: 0
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/README.md
---

<!-- Generated from packages/client-sdk/README.md: edit it there, never here. -->

# Sofie Client SDK

A TypeScript client for [Sofie](https://github.com/Sofie-Automation/sofie-core): live state from the Live Status Gateway (LSG), and actions through Sofie's REST API.

- Playlists, rundowns, segments, parts, pieces and more, as linked objects kept up to date.
- Events for what happens in the show, like `partTake` and `playlistActivate`.
- Actions on those objects, like `playlist.activateRehearsal()` and `part.take()`.
- `useSofie` for React, `watch` for Node.
- Snapshots: the client's state saved as JSON, to start a client from without Sofie running.

## Getting started

```bash
yarn add @sofie-automation/client-sdk
```

Activate the first playlist in rehearsal, and take its first part once it's active:

```ts
import { SofieClient } from '@sofie-automation/client-sdk'

const client = new SofieClient()

client.on('clientReady', () => {
	const playlist = client.playlists.all()[0]
	console.log(`Activating "${playlist.name}"`)
	void playlist.activateRehearsal()
})

client.on('playlistActivate', (playlist) => {
	console.log(`"${playlist.name}" is active. Taking`)
	void playlist.take()
})
```

`clientReady` fires once the first state has arrived, so the playlists are there to read.

## Watching

Every object has `watch`, to follow one value of it:

```ts
client.on('playlistActivate', (playlist) => {
	const stop = playlist.watch(
		(p) => p.nextPart?.name,
		(name) => console.log(`Next: ${name}`)
	)
})
```

- The listener fires when the selected value changes
- It stops by itself once the object is deleted.
- `client.watch` does the same across the whole client.

## Connecting

With no options, the client connects to Sofie and the LSG on localhost. Behind a reverse proxy, or under a subpath, give each API its URL:

```ts
const client = new SofieClient({
	restAPI: { url: 'https://example.com/sofie/api/v1.0' },
	lsgAPI: { url: 'wss://example.com/sofie/lsg' },
})
```

| Option                    | Default                          |                                                                         |
| ------------------------- | -------------------------------- | ----------------------------------------------------------------------- |
| `restAPI.url`             | `http://localhost:3000/api/v1.0` | The REST API's address, path included                                   |
| `restAPI.fetch`           | The global `fetch`               | Makes every REST request                                                |
| `lsgAPI.url`              | `ws://localhost:8080`            | The LSG's address, path included. `http(s)` works as `ws(s)`            |
| `lsgAPI.WebSocket`        | The global `WebSocket`           | The class that opens the LSG connection, on every connect and reconnect |
| `lsgAPI.reconnectDelayMs` | `3000`                           | How long to wait before reconnecting. `false` never reconnects          |

### Headers and auth

Pass your own `fetch` and `WebSocket` to add headers:

```ts
import { WebSocket } from 'ws'

class AuthedWebSocket extends WebSocket {
	constructor(url: string) {
		super(url, { headers: { Authorization: `Bearer ${token}` } })
	}
}

const client = new SofieClient({
	restAPI: {
		fetch: async (input, init) =>
			fetch(input, {
				...init,
				headers: {
					...init?.headers,
					Authorization: `Bearer ${token}`,
				},
			}),
	},
	lsgAPI: { WebSocket: AuthedWebSocket },
})
```

## Tracking

By default the client keeps every type up to date from the start. To fetch less, list the types to keep with `track`:

```ts
import { EntityType, SofieClient } from '@sofie-automation/client-sdk'

const client = new SofieClient({ track: [EntityType.PLAYLIST, EntityType.PART] })
```

- A type's parents come along: tracking parts also tracks segments, rundowns and playlists.
- Other types are fetched only while `useSofie` or `client.watch` reads them, and kept for `untrackDelayMs` (default `5000`) after the last read.
- A plain read of an untracked type, outside `useSofie` or `client.watch`, finds nothing.
- Events only fire for tracked types.

## React

```tsx
import { SofieProvider, useSofie, useSofieClient } from '@sofie-automation/client-sdk/react'

function App() {
	return (
		<SofieProvider client={client}>
			<NextPart />
		</SofieProvider>
	)
}

function NextPart() {
	const client = useSofieClient()
	const name = useSofie((c) => c.playlists.active?.nextPart?.name)
	return (
		<p>
			Next: {name}
			<button onClick={() => void client.take()}>Take</button>
		</p>
	)
}
```

`useSofie` re-renders only when the selected value changes.

## Snapshots

`JSON.stringify(client)` saves everything the client has loaded. A client started from that snapshot has the same state, without connecting to the LSG:

```ts
const client = new SofieClient({ snapshot: JSON.parse(json) })
```

Getters, `watch` and `useSofie` work as usual, and actions still go to the REST API. See [Snapshots](https://sofie-automation.github.io/sofie-core/docs/next/client-sdk/snapshots) for what a snapshot contains.

## Development

```bash
yarn install
yarn build
yarn lint
yarn unit
yarn test
```
