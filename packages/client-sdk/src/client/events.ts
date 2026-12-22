import type { Studio } from '#client-sdk/structures/studio.js'
import type { Playlist } from '#client-sdk/structures/playlist.js'
import type { Rundown } from '#client-sdk/structures/rundown.js'
import type { Segment } from '#client-sdk/structures/segment.js'
import type { Part } from '#client-sdk/structures/part.js'
import type { Piece } from '#client-sdk/structures/piece.js'
import type { AbSession } from '#client-sdk/structures/abSession.js'
import type { Package } from '#client-sdk/structures/package.js'
import type { Bucket } from '#client-sdk/structures/bucket.js'
import type { AdLib } from '#client-sdk/structures/adLib.js'
import type { Notification } from '#client-sdk/structures/notification.js'
import type { TTimer } from '#client-sdk/structures/tTimer.js'
import type { NotificationSeverity, PackageStatus } from '@sofie-automation/live-status-gateway-api/dist'
import type { SofieClient } from '#client-sdk/client/index.js'

/** Options for adding a listener to the SofieClient. */
export interface ClientListenOptions {
	/** The value of `this` inside the listener. */
	context?: unknown
	/**
	 * Removes the listener once the signal aborts, as off() with the same listener and context would.
	 * A signal that is already aborted registers nothing.
	 */
	signal?: AbortSignal
}

/** Options for removing a listener from the SofieClient. */
export interface ClientUnlistenOptions {
	/** Only removes the listener if it was added with this context. */
	context?: unknown
}

/** The events the SofieClient emits, with the arguments their listeners get. */
export interface ClientEvents {
	/**
	 * The first connection is up, and the always-tracked types hold Sofie's current state: read it here, then follow the changes.
	 * Not fired again on a reconnect.
	 * With the snapshot option, it fires right after the client is created, with the snapshot's state.
	 */
	clientReady: [client: SofieClient]
	/** Every connection, reconnects included. */
	connected: []
	/** The connection dropped. The client reconnects by itself, unless lsgAPI.reconnectDelayMs is false. */
	disconnected: []
	/** What the client is doing, for logging. */
	debug: [message: string]
	/** Something unexpected that the client recovered from. */
	warn: [message: string]
	/** A connection attempt or the connection failed, or a message from the LSG couldn't be read. */
	error: [error: Error]
	/** A studio was added in Sofie. Not fired when data fills in from tracking or a playlist switch. */
	studioCreate: [studio: Studio]
	/** oldStudio is a copy from before the change: it isn't kept up to date. */
	studioUpdate: [oldStudio: Studio, newStudio: Studio]
	/** A studio was removed in Sofie. Not fired when data empties from tracking or a playlist switch. */
	studioDelete: [studio: Studio]
	/** A playlist was added in Sofie. Not fired when data fills in from tracking or a playlist switch. */
	playlistCreate: [playlist: Playlist]
	/** oldPlaylist is a copy from before the change: it isn't kept up to date. */
	playlistUpdate: [oldPlaylist: Playlist, newPlaylist: Playlist]
	/** A playlist was removed in Sofie. Not fired when data empties from tracking or a playlist switch. */
	playlistDelete: [playlist: Playlist]
	/** The playlist went from inactive to on air or rehearsal. */
	playlistActivate: [playlist: Playlist]
	/** The playlist went from on air or rehearsal to inactive. */
	playlistDeactivate: [playlist: Playlist]
	/** The active playlist switched between on air and rehearsal. */
	playlistModeChange: [playlist: Playlist]
	/** A rundown was added in Sofie. Not fired when data fills in from tracking or a playlist switch. */
	rundownCreate: [rundown: Rundown]
	/** oldRundown is a copy from before the change: it isn't kept up to date. */
	rundownUpdate: [oldRundown: Rundown, newRundown: Rundown]
	/** A rundown was removed in Sofie. Not fired when data empties from tracking or a playlist switch. */
	rundownDelete: [rundown: Rundown]
	/** The active playlist's current part moved into another rundown. previousRundown is undefined on the first take. */
	rundownChange: [rundown: Rundown, previousRundown: Rundown | undefined]
	/** A segment was added in Sofie. Not fired when data fills in from tracking or a playlist switch. */
	segmentCreate: [segment: Segment]
	/** oldSegment is a copy from before the change: it isn't kept up to date. */
	segmentUpdate: [oldSegment: Segment, newSegment: Segment]
	/** A segment was removed in Sofie. Not fired when data empties from tracking or a playlist switch. */
	segmentDelete: [segment: Segment]
	/** The active playlist's current part moved into another segment. previousSegment is undefined on the first take. */
	segmentChange: [segment: Segment, previousSegment: Segment | undefined]
	/** A part was added in Sofie. Not fired when data fills in from tracking or a playlist switch. */
	partCreate: [part: Part]
	/** oldPart is a copy from before the change: it isn't kept up to date. */
	partUpdate: [oldPart: Part, newPart: Part]
	/** A part was removed in Sofie. Not fired when data empties from tracking or a playlist switch. */
	partDelete: [part: Part]
	/** The active playlist's current part changed, a retake of the same part included. previousPart is undefined on the first take. */
	partTake: [part: Part, previousPart: Part | undefined]
	/** The active playlist's next part changed. part is undefined when the next part was cleared. */
	partNextChange: [part: Part | undefined, previousPart: Part | undefined]
	/** A piece was added in Sofie. Not fired when data fills in from tracking or a playlist switch. */
	pieceCreate: [piece: Piece]
	/** oldPiece is a copy from before the change: it isn't kept up to date. */
	pieceUpdate: [oldPiece: Piece, newPiece: Piece]
	/** A piece was removed in Sofie. Not fired when data empties from tracking or a playlist switch. */
	pieceDelete: [piece: Piece]
	/** The piece went on air. */
	pieceStart: [piece: Piece]
	/** The piece went off air. */
	pieceEnd: [piece: Piece]
	/** A piece on air started using this session, with the player it got. */
	abSessionStart: [session: AbSession]
	/** No piece on air uses this session any more. */
	abSessionEnd: [session: AbSession]
	/** A package was added in Sofie. Not fired when data fills in from tracking or a playlist switch. */
	packageCreate: [pkg: Package]
	/** oldPackage is a copy from before the change: it isn't kept up to date. */
	packageUpdate: [oldPackage: Package, newPackage: Package]
	/** A package was removed in Sofie. Not fired when data empties from tracking or a playlist switch. */
	packageDelete: [pkg: Package]
	/** The package's status changed, e.g. from missing to ok. */
	packageStatusChange: [pkg: Package, previousStatus: PackageStatus]
	/** A bucket was added in Sofie. Not fired when data fills in from tracking or a playlist switch. */
	bucketCreate: [bucket: Bucket]
	/** oldBucket is a copy from before the change: it isn't kept up to date. */
	bucketUpdate: [oldBucket: Bucket, newBucket: Bucket]
	/** A bucket was removed in Sofie. Not fired when data empties from tracking or a playlist switch. */
	bucketDelete: [bucket: Bucket]
	/** Rundown, global and bucket adLibs alike: tell them apart with instanceof RundownAdLib, GlobalAdLib or BucketAdLib. */
	adLibCreate: [adLib: AdLib]
	/** oldAdLib is a copy from before the change: it isn't kept up to date. A move to another bucket is an update too. */
	adLibUpdate: [oldAdLib: AdLib, newAdLib: AdLib]
	/** An adLib was removed in Sofie. Not fired when data empties from tracking or a playlist switch. */
	adLibDelete: [adLib: AdLib]
	/** A notification was added in Sofie. Not fired when data fills in from tracking or a playlist switch. */
	notificationCreate: [notification: Notification]
	/** oldNotification is a copy from before the change: it isn't kept up to date. */
	notificationUpdate: [oldNotification: Notification, newNotification: Notification]
	/** The notification is no longer active: resolved, cleared or expired. */
	notificationDelete: [notification: Notification]
	/** The notification's severity changed, e.g. from warning to error. */
	notificationSeverityChange: [notification: Notification, previousSeverity: NotificationSeverity]
	/** The t-timer went from stopped to running. */
	tTimerStart: [timer: TTimer]
	/** The t-timer went from running to paused. */
	tTimerPause: [timer: TTimer]
	/** The t-timer went from paused to running. */
	tTimerResume: [timer: TTimer]
	/** The t-timer went from running or paused to stopped. */
	tTimerStop: [timer: TTimer]
	/** The t-timer was reconfigured: its mode or its settings changed. */
	tTimerModeChange: [timer: TTimer, previousMode: TTimer['mode']]
	/** A running t-timer reached its zero time. Timed by the client's clock. */
	tTimerZero: [timer: TTimer]
}
