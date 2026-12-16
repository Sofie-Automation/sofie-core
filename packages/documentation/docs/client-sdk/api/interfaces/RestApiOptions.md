---
slug: /client-sdk/client/rest-api-options
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/handlers/types.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# RestApiOptions

Where and how the client reaches Sofie's REST API, for actions.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-fetch"></a> `fetch?` | `Object` | Makes every REST request, in place of the global fetch. Wrap fetch to add headers (like auth), retries or logging. Default: the global fetch |
| <a id="property-url"></a> `url?` | `string` \| `URL` | The REST API's address, path included, e.g. `https://example.com/sofie/api/v1.0`. Default: http://localhost:3000/api/v1.0 |
