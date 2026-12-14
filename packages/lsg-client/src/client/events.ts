import type { Studio } from '#lsg-client/structures/studio.js'
import type { Playlist } from '#lsg-client/structures/playlist.js'
import type { Rundown } from '#lsg-client/structures/rundown.js'
import type { Segment } from '#lsg-client/structures/segment.js'
import type { Part } from '#lsg-client/structures/part.js'
import type { Piece } from '#lsg-client/structures/piece.js'
import type { AbSession } from '#lsg-client/structures/abSession.js'
import type { Package } from '#lsg-client/structures/package.js'
import type { Bucket } from '#lsg-client/structures/bucket.js'
import type { AdLib } from '#lsg-client/structures/adLib.js'
import type { Notification } from '#lsg-client/structures/notification.js'
import type { TTimer } from '#lsg-client/structures/tTimer.js'
import type { NotificationSeverity, PackageStatus } from '@sofie-automation/live-status-gateway-api/dist'
import type { LSGEvents } from '#lsg-client/handlers/lsgHandler.js'
import type { SofieClient } from '#lsg-client/client/index.js'

/** The events the SofieClient emits, with the arguments their listeners get. */
export interface ClientEvents {
	/** The first connection is up. Not fired again on a reconnect. */
	clientReady: [client: SofieClient]
	/** Every connection, reconnects included. */
	connected: []
	disconnected: []
	/** What the client is doing, for logging. */
	debug: [message: string]
	/** Something unexpected that the client recovered from. */
	warn: [message: string]
	error: [error: Error]
	studioCreate: [studio: Studio]
	/** oldStudio is a copy from before the change: it isn't kept up to date. */
	studioUpdate: [oldStudio: Studio, newStudio: Studio]
	studioDelete: [studio: Studio]
	playlistCreate: [playlist: Playlist]
	/** oldPlaylist is a copy from before the change: it isn't kept up to date. */
	playlistUpdate: [oldPlaylist: Playlist, newPlaylist: Playlist]
	playlistDelete: [playlist: Playlist]
	/** The playlist went from inactive to on air or rehearsal. */
	playlistActivate: [playlist: Playlist]
	/** The playlist went from on air or rehearsal to inactive. */
	playlistDeactivate: [playlist: Playlist]
	/** The active playlist switched between on air and rehearsal. */
	playlistModeChange: [playlist: Playlist]
	rundownCreate: [rundown: Rundown]
	/** oldRundown is a copy from before the change: it isn't kept up to date. */
	rundownUpdate: [oldRundown: Rundown, newRundown: Rundown]
	rundownDelete: [rundown: Rundown]
	/** The active playlist's current part moved into another rundown. previousRundown is undefined on the first take. */
	rundownChange: [rundown: Rundown, previousRundown: Rundown | undefined]
	segmentCreate: [segment: Segment]
	/** oldSegment is a copy from before the change: it isn't kept up to date. */
	segmentUpdate: [oldSegment: Segment, newSegment: Segment]
	segmentDelete: [segment: Segment]
	/** The active playlist's current part moved into another segment. previousSegment is undefined on the first take. */
	segmentChange: [segment: Segment, previousSegment: Segment | undefined]
	partCreate: [part: Part]
	/** oldPart is a copy from before the change: it isn't kept up to date. */
	partUpdate: [oldPart: Part, newPart: Part]
	partDelete: [part: Part]
	/** The active playlist's current part changed, a retake of the same part included. previousPart is undefined on the first take. */
	partTake: [part: Part, previousPart: Part | undefined]
	/** The active playlist's next part changed. part is undefined when the next part was cleared. */
	partNextChange: [part: Part | undefined, previousPart: Part | undefined]
	pieceCreate: [piece: Piece]
	/** oldPiece is a copy from before the change: it isn't kept up to date. */
	pieceUpdate: [oldPiece: Piece, newPiece: Piece]
	pieceDelete: [piece: Piece]
	/** The piece went on air. */
	pieceStart: [piece: Piece]
	/** The piece went off air. */
	pieceEnd: [piece: Piece]
	/** A piece on air started using this session, with the player it got. */
	abSessionStart: [session: AbSession]
	/** No piece on air uses this session any more. */
	abSessionEnd: [session: AbSession]
	packageCreate: [pkg: Package]
	/** oldPackage is a copy from before the change: it isn't kept up to date. */
	packageUpdate: [oldPackage: Package, newPackage: Package]
	packageDelete: [pkg: Package]
	/** The package's status changed, e.g. from missing to ok. */
	packageStatusChange: [pkg: Package, previousStatus: PackageStatus]
	bucketCreate: [bucket: Bucket]
	/** oldBucket is a copy from before the change: it isn't kept up to date. */
	bucketUpdate: [oldBucket: Bucket, newBucket: Bucket]
	bucketDelete: [bucket: Bucket]
	/** Rundown, global and bucket adLibs alike: adLib.parentRef.type tells which. */
	adLibCreate: [adLib: AdLib]
	/** oldAdLib is a copy from before the change: it isn't kept up to date. A move to another bucket is an update too. */
	adLibUpdate: [oldAdLib: AdLib, newAdLib: AdLib]
	adLibDelete: [adLib: AdLib]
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

/** The raw LSG messages the client passes on, under their topic name. */
export type LSGClientEvents = { [E in LSGEvents]: [data: unknown] }
