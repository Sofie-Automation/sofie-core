---
slug: /client-sdk/client/client-events
custom_edit_url: https://github.com/Sofie-Automation/sofie-core/edit/main/packages/client-sdk/src/client/events.ts
---

<!-- Generated from the doc comments in packages/client-sdk/src: edit them there, never here. -->

# ClientEvents

The events the SofieClient emits, with the arguments their listeners get.

## Properties

| Property | Type | Description |
| :------ | :------ | :------ |
| <a id="property-absessionend"></a> `abSessionEnd` | \[`session`: [`AbSession`](../classes/AbSession.md)\] | No piece on air uses this session any more. |
| <a id="property-absessionstart"></a> `abSessionStart` | \[`session`: [`AbSession`](../classes/AbSession.md)\] | A piece on air started using this session, with the player it got. |
| <a id="property-adlibcreate"></a> `adLibCreate` | \[`adLib`: [`AdLib`](../classes/AdLib.md)\] | Rundown, global and bucket adLibs alike: tell them apart with instanceof RundownAdLib, GlobalAdLib or BucketAdLib. |
| <a id="property-adlibdelete"></a> `adLibDelete` | \[`adLib`: [`AdLib`](../classes/AdLib.md)\] | An adLib was removed in Sofie. Not fired when data empties from tracking or a playlist switch. |
| <a id="property-adlibupdate"></a> `adLibUpdate` | \[`oldAdLib`: [`AdLib`](../classes/AdLib.md), `newAdLib`: [`AdLib`](../classes/AdLib.md)\] | oldAdLib is a copy from before the change: it isn't kept up to date. A move to another bucket is an update too. |
| <a id="property-bucketcreate"></a> `bucketCreate` | \[`bucket`: [`Bucket`](../classes/Bucket.md)\] | A bucket was added in Sofie. Not fired when data fills in from tracking or a playlist switch. |
| <a id="property-bucketdelete"></a> `bucketDelete` | \[`bucket`: [`Bucket`](../classes/Bucket.md)\] | A bucket was removed in Sofie. Not fired when data empties from tracking or a playlist switch. |
| <a id="property-bucketupdate"></a> `bucketUpdate` | \[`oldBucket`: [`Bucket`](../classes/Bucket.md), `newBucket`: [`Bucket`](../classes/Bucket.md)\] | oldBucket is a copy from before the change: it isn't kept up to date. |
| <a id="property-clientready"></a> `clientReady` | \[`client`: [`SofieClient`](../classes/SofieClient.md)\] | The first connection is up, and the always-tracked types hold Sofie's current state: read it here, then follow the changes. Not fired again on a reconnect. With the snapshot option, it fires right after the client is created, with the snapshot's state. |
| <a id="property-connected"></a> `connected` | \[\] | Every connection, reconnects included. |
| <a id="property-debug"></a> `debug` | \[`message`: `string`\] | What the client is doing, for logging. |
| <a id="property-disconnected"></a> `disconnected` | \[\] | The connection dropped. The client reconnects by itself, unless lsgAPI.reconnectDelayMs is false. |
| <a id="property-error"></a> `error` | \[`error`: `Error`\] | A connection attempt or the connection failed, or a message from the LSG couldn't be read. |
| <a id="property-notificationcreate"></a> `notificationCreate` | \[`notification`: [`Notification`](../classes/Notification.md)\] | A notification was added in Sofie. Not fired when data fills in from tracking or a playlist switch. |
| <a id="property-notificationdelete"></a> `notificationDelete` | \[`notification`: [`Notification`](../classes/Notification.md)\] | The notification is no longer active: resolved, cleared or expired. |
| <a id="property-notificationseveritychange"></a> `notificationSeverityChange` | \[`notification`: [`Notification`](../classes/Notification.md), `previousSeverity`: [`NotificationSeverity`](../enumerations/NotificationSeverity.md)\] | The notification's severity changed, e.g. from warning to error. |
| <a id="property-notificationupdate"></a> `notificationUpdate` | \[`oldNotification`: [`Notification`](../classes/Notification.md), `newNotification`: [`Notification`](../classes/Notification.md)\] | oldNotification is a copy from before the change: it isn't kept up to date. |
| <a id="property-packagecreate"></a> `packageCreate` | \[`pkg`: [`Package`](../classes/Package.md)\] | A package was added in Sofie. Not fired when data fills in from tracking or a playlist switch. |
| <a id="property-packagedelete"></a> `packageDelete` | \[`pkg`: [`Package`](../classes/Package.md)\] | A package was removed in Sofie. Not fired when data empties from tracking or a playlist switch. |
| <a id="property-packagestatuschange"></a> `packageStatusChange` | \[`pkg`: [`Package`](../classes/Package.md), `previousStatus`: `PackageStatus`\] | The package's status changed, e.g. from missing to ok. |
| <a id="property-packageupdate"></a> `packageUpdate` | \[`oldPackage`: [`Package`](../classes/Package.md), `newPackage`: [`Package`](../classes/Package.md)\] | oldPackage is a copy from before the change: it isn't kept up to date. |
| <a id="property-partcreate"></a> `partCreate` | \[`part`: [`Part`](../classes/Part.md)\] | A part was added in Sofie. Not fired when data fills in from tracking or a playlist switch. |
| <a id="property-partdelete"></a> `partDelete` | \[`part`: [`Part`](../classes/Part.md)\] | A part was removed in Sofie. Not fired when data empties from tracking or a playlist switch. |
| <a id="property-partnextchange"></a> `partNextChange` | \[`part`: [`Part`](../classes/Part.md), `previousPart`: [`Part`](../classes/Part.md)\] | The active playlist's next part changed. part is undefined when the next part was cleared. |
| <a id="property-parttake"></a> `partTake` | \[`part`: [`Part`](../classes/Part.md), `previousPart`: [`Part`](../classes/Part.md)\] | The active playlist's current part changed, a retake of the same part included. previousPart is undefined on the first take. |
| <a id="property-partupdate"></a> `partUpdate` | \[`oldPart`: [`Part`](../classes/Part.md), `newPart`: [`Part`](../classes/Part.md)\] | oldPart is a copy from before the change: it isn't kept up to date. |
| <a id="property-piececreate"></a> `pieceCreate` | \[`piece`: [`Piece`](../classes/Piece.md)\] | A piece was added in Sofie. Not fired when data fills in from tracking or a playlist switch. |
| <a id="property-piecedelete"></a> `pieceDelete` | \[`piece`: [`Piece`](../classes/Piece.md)\] | A piece was removed in Sofie. Not fired when data empties from tracking or a playlist switch. |
| <a id="property-pieceend"></a> `pieceEnd` | \[`piece`: [`Piece`](../classes/Piece.md)\] | The piece went off air. |
| <a id="property-piecestart"></a> `pieceStart` | \[`piece`: [`Piece`](../classes/Piece.md)\] | The piece went on air. |
| <a id="property-pieceupdate"></a> `pieceUpdate` | \[`oldPiece`: [`Piece`](../classes/Piece.md), `newPiece`: [`Piece`](../classes/Piece.md)\] | oldPiece is a copy from before the change: it isn't kept up to date. |
| <a id="property-playlistactivate"></a> `playlistActivate` | \[`playlist`: [`Playlist`](../classes/Playlist.md)\] | The playlist went from inactive to on air or rehearsal. |
| <a id="property-playlistcreate"></a> `playlistCreate` | \[`playlist`: [`Playlist`](../classes/Playlist.md)\] | A playlist was added in Sofie. Not fired when data fills in from tracking or a playlist switch. |
| <a id="property-playlistdeactivate"></a> `playlistDeactivate` | \[`playlist`: [`Playlist`](../classes/Playlist.md)\] | The playlist went from on air or rehearsal to inactive. |
| <a id="property-playlistdelete"></a> `playlistDelete` | \[`playlist`: [`Playlist`](../classes/Playlist.md)\] | A playlist was removed in Sofie. Not fired when data empties from tracking or a playlist switch. |
| <a id="property-playlistmodechange"></a> `playlistModeChange` | \[`playlist`: [`Playlist`](../classes/Playlist.md)\] | The active playlist switched between on air and rehearsal. |
| <a id="property-playlistupdate"></a> `playlistUpdate` | \[`oldPlaylist`: [`Playlist`](../classes/Playlist.md), `newPlaylist`: [`Playlist`](../classes/Playlist.md)\] | oldPlaylist is a copy from before the change: it isn't kept up to date. |
| <a id="property-rundownchange"></a> `rundownChange` | \[`rundown`: [`Rundown`](../classes/Rundown.md), `previousRundown`: [`Rundown`](../classes/Rundown.md)\] | The active playlist's current part moved into another rundown. previousRundown is undefined on the first take. |
| <a id="property-rundowncreate"></a> `rundownCreate` | \[`rundown`: [`Rundown`](../classes/Rundown.md)\] | A rundown was added in Sofie. Not fired when data fills in from tracking or a playlist switch. |
| <a id="property-rundowndelete"></a> `rundownDelete` | \[`rundown`: [`Rundown`](../classes/Rundown.md)\] | A rundown was removed in Sofie. Not fired when data empties from tracking or a playlist switch. |
| <a id="property-rundownupdate"></a> `rundownUpdate` | \[`oldRundown`: [`Rundown`](../classes/Rundown.md), `newRundown`: [`Rundown`](../classes/Rundown.md)\] | oldRundown is a copy from before the change: it isn't kept up to date. |
| <a id="property-segmentchange"></a> `segmentChange` | \[`segment`: [`Segment`](../classes/Segment.md), `previousSegment`: [`Segment`](../classes/Segment.md)\] | The active playlist's current part moved into another segment. previousSegment is undefined on the first take. |
| <a id="property-segmentcreate"></a> `segmentCreate` | \[`segment`: [`Segment`](../classes/Segment.md)\] | A segment was added in Sofie. Not fired when data fills in from tracking or a playlist switch. |
| <a id="property-segmentdelete"></a> `segmentDelete` | \[`segment`: [`Segment`](../classes/Segment.md)\] | A segment was removed in Sofie. Not fired when data empties from tracking or a playlist switch. |
| <a id="property-segmentupdate"></a> `segmentUpdate` | \[`oldSegment`: [`Segment`](../classes/Segment.md), `newSegment`: [`Segment`](../classes/Segment.md)\] | oldSegment is a copy from before the change: it isn't kept up to date. |
| <a id="property-studiocreate"></a> `studioCreate` | \[`studio`: [`Studio`](../classes/Studio.md)\] | A studio was added in Sofie. Not fired when data fills in from tracking or a playlist switch. |
| <a id="property-studiodelete"></a> `studioDelete` | \[`studio`: [`Studio`](../classes/Studio.md)\] | A studio was removed in Sofie. Not fired when data empties from tracking or a playlist switch. |
| <a id="property-studioupdate"></a> `studioUpdate` | \[`oldStudio`: [`Studio`](../classes/Studio.md), `newStudio`: [`Studio`](../classes/Studio.md)\] | oldStudio is a copy from before the change: it isn't kept up to date. |
| <a id="property-ttimermodechange"></a> `tTimerModeChange` | \[`timer`: [`TTimer`](../classes/TTimer.md), `previousMode`: `TimerModeCountdown` \| `TimerModeFreeRun` \| `TimerModeTimeOfDay` \| `null`\] | The t-timer was reconfigured: its mode or its settings changed. |
| <a id="property-ttimerpause"></a> `tTimerPause` | \[`timer`: [`TTimer`](../classes/TTimer.md)\] | The t-timer went from running to paused. |
| <a id="property-ttimerresume"></a> `tTimerResume` | \[`timer`: [`TTimer`](../classes/TTimer.md)\] | The t-timer went from paused to running. |
| <a id="property-ttimerstart"></a> `tTimerStart` | \[`timer`: [`TTimer`](../classes/TTimer.md)\] | The t-timer went from stopped to running. |
| <a id="property-ttimerstop"></a> `tTimerStop` | \[`timer`: [`TTimer`](../classes/TTimer.md)\] | The t-timer went from running or paused to stopped. |
| <a id="property-ttimerzero"></a> `tTimerZero` | \[`timer`: [`TTimer`](../classes/TTimer.md)\] | A running t-timer reached its zero time. Timed by the client's clock. |
| <a id="property-warn"></a> `warn` | \[`message`: `string`\] | Something unexpected that the client recovered from. |
