---
slug: /client-sdk/client/lsg-web-socket
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/handlers/types.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# LsgWebSocket

The parts of a WebSocket the client uses.
The global WebSocket and the `ws` package's both fit it.

## Properties

| Property | Modifier | Type | Description |
| :------ | :------ | :------ | :------ |
| <a id="property-readystate"></a> `readyState` | `readonly` | `number` | The connection's state: 1 while open, as WebSocket.OPEN. |
| <a id="property-url"></a> `url` | `readonly` | `string` | The address the connection was opened to. |

## Methods

### addEventListener()

```ts
addEventListener(type, listener): void;
```

Listens for the connection opening, closing, failing and receiving messages.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `type` | `"error"` \| `"message"` \| `"open"` \| `"close"` |
| `listener` | `Object` |

### close()

```ts
close(): void;
```

Closes the connection.

### send()

```ts
send(data): void;
```

Sends a message to the LSG.

#### Parameters

| Parameter | Type |
| :------ | :------ |
| `data` | `string` |

