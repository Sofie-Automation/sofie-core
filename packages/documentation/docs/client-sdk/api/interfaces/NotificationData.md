---
slug: /client-sdk/snapshots/notification-data
displayed_sidebar: clientSdk
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/structures/notification.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# NotificationData

The data fields of a notification.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-created"></a> `created` | `number` | When the notification was created (Unix timestamp, ms). |
| <a id="property-display"></a> `display` | [`NotificationDisplayTarget`](../enumerations/NotificationDisplayTarget.md)[] | Where the notification is meant to be shown: the notification center, the header of its segment, or both. |
| <a id="property-id"></a> `id` | `string` | Unique id of the notification. |
| <a id="property-message"></a> `message` | `string` | The message of the notification |
| <a id="property-modified"></a> `modified?` | `number` | When the notification last changed (Unix timestamp, ms). |
| <a id="property-severity"></a> `severity` | [`NotificationSeverity`](../enumerations/NotificationSeverity.md) | Severity level of the notification. |
