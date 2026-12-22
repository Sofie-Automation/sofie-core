---
slug: /client-sdk/options-and-types/listen-options
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/contracts/eventSource.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# ListenOptions

Options for registering a listener.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-signal"></a> `signal?` | `AbortSignal` | Removes the listener once the signal aborts. A signal that is already aborted registers nothing. |

***

## ClientListenOptions

Options for adding a listener to the SofieClient.

### Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="clientlistenoptions-property-context"></a> `context?` | `unknown` | The value of `this` inside the listener. |
| <a id="clientlistenoptions-property-signal"></a> `signal?` | `AbortSignal` | Removes the listener once the signal aborts, as off() with the same listener and context would. A signal that is already aborted registers nothing. |

***

## ClientUnlistenOptions

Options for removing a listener from the SofieClient.

### Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="clientunlistenoptions-property-context"></a> `context?` | `unknown` | Only removes the listener if it was added with this context. |
