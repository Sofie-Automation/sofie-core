/**
 * The client, its structures and managers, imported from `@sofie-automation/client-sdk`.
 * @module
 * @mergeModuleWith <project>
 */
/** This package's npm name. */
export const PACKAGE_NAME = '@sofie-automation/client-sdk'

export { SofieClient, type ClientJSON } from './client/index.js'
export type { ClientEvents, ClientListenOptions, ClientUnlistenOptions } from './client/events.js'
export type { ListenOptions } from './contracts/eventSource.js'
export { SofieActionError } from './handlers/rest/sofieActionError.js'
export type { LsgApiOptions, LsgWebSocket, RestApiOptions, SofieClientOptions } from './handlers/types.js'
export { EntityType } from './contracts/entities.js'

export { StudioManager } from './managers/studioManager.js'
export { BucketManager } from './managers/bucketManager.js'
export { PlaylistManager } from './managers/playlistManager.js'
export { RundownManager } from './managers/rundownManager.js'
export { SegmentManager } from './managers/segmentManager.js'
export { PartManager } from './managers/partManager.js'
export { PieceManager } from './managers/pieceManager.js'
export { SourceLayerManager } from './managers/sourceLayerManager.js'
export { OutputLayerManager } from './managers/outputLayerManager.js'
export { TTimerManager } from './managers/tTimerManager.js'
export { AdLibManager } from './managers/adLibManager.js'
export { PackageManager } from './managers/packageManager.js'
export { NotificationManager } from './managers/notificationManager.js'
export { AbSessionManager } from './managers/abSessionManager.js'

export { Studio, type StudioData, type StudioJSON } from './structures/studio.js'
export { Bucket, type BucketData, type BucketJSON } from './structures/bucket.js'
export type { BucketAdLibImport } from './structures/bucket.js'
export { Playlist, type PlaylistData, type PlaylistJSON } from './structures/playlist.js'
export { Rundown, type RundownData, type RundownJSON } from './structures/rundown.js'
export { Segment, type SegmentData, type SegmentJSON } from './structures/segment.js'
export { Part, type PartData, type PartJSON } from './structures/part.js'
export { Piece, type PieceData, type PieceJSON } from './structures/piece.js'
export type { Serialized } from './structures/base.js'
export { SourceLayer, type SourceLayerData, type SourceLayerJSON } from './structures/sourceLayer.js'
export { OutputLayer, type OutputLayerData, type OutputLayerJSON } from './structures/outputLayer.js'
export { TTimer, type TTimerData, type TTimerJSON } from './structures/tTimer.js'
export { Timer, type TimerState } from './structures/timing/timer.js'
export type { PlaylistTiming } from './structures/timing/playlistTiming.js'
export type { SegmentTiming } from './structures/timing/segmentTiming.js'
export type { PartTiming } from './structures/timing/partTiming.js'
export type { PieceTiming } from './structures/timing/pieceTiming.js'
export { AdLib, RundownAdLib, GlobalAdLib, BucketAdLib } from './structures/adLib.js'
export type { AdLibExecuteOptions, PlaylistAdLibExecuteOptions, AdLibData, AdLibJSON } from './structures/adLib.js'
export { Package, type PackageData, type PackageJSON } from './structures/package.js'
export { Notification, type NotificationData, type NotificationJSON } from './structures/notification.js'
export { AbSession, type AbSessionData, type AbSessionJSON } from './structures/abSession.js'

export {
	ResolvedPartState,
	PlaylistActivationStatus,
	ActivePlaylistTimingMode,
	SegmentCountdownType,
	NotificationDisplayTarget,
	NotificationSeverity,
	NotificationTargetType,
} from '@sofie-automation/live-status-gateway-api/dist'

export type {
	ResolvedPlaylistEvent,
	ResolvedRundown,
	ResolvedSegment,
	ResolvedPart,
	ResolvedPiece,
} from '@sofie-automation/live-status-gateway-api/dist'
