---
slug: /client-sdk/client/lsg-api-options
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/handlers/types.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# LsgApiOptions

Where and how the client reaches the Live Status Gateway, for live state.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-reconnectdelayms"></a> `reconnectDelayMs?` | `number` \| `false` | How long to wait before reconnecting after the connection is lost or a connection attempt fails. Set to false to never reconnect automatically. Default: 3000 |
| <a id="property-url"></a> `url?` | `string` \| `URL` | The Live Status Gateway's address, path included, e.g. `wss://example.com/sofie/lsg`. http and https work too, as ws and wss. Default: ws://localhost:8080 |
| <a id="property-websocket"></a> `WebSocket?` | `Object` | Opens the connection to the LSG, in place of the global WebSocket. Called on every connect, reconnects included. Pass another implementation, or a subclass that adds headers (like auth): e.g. the `ws` package's WebSocket. Default: the global WebSocket |
