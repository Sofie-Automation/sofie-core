/**
 * The client, its structures and managers, imported from `@sofie-automation/client-sdk`.
 * @module
 * @mergeModuleWith <project>
 */
/** This package's npm name. */
export const PACKAGE_NAME = '@sofie-automation/client-sdk'

export { SofieClient, type ClientJSON } from './client/index.js'
export type { ClientEvents } from './client/events.js'
export { SofieActionError } from './handlers/rest/sofieActionError.js'
export type { LsgApiOptions, LsgWebSocket, RestApiOptions, SofieClientOptions } from './handlers/types.js'
export { EntityType } from './contracts/entities.js'

export { StudioManager } from './managers/studioManager.js'
export { PlaylistManager } from './managers/playlistManager.js'

export { Studio, type StudioData, type StudioJSON } from './structures/studio.js'
export { Playlist, type PlaylistData, type PlaylistJSON } from './structures/playlist.js'
export type { Serialized } from './structures/base.js'
export { Timer, type TimerState } from './structures/timing/timer.js'
export type { PlaylistTiming } from './structures/timing/playlistTiming.js'

export { PlaylistActivationStatus, ActivePlaylistTimingMode } from '@sofie-automation/live-status-gateway-api/dist'

export type { ResolvedPlaylistEvent } from '@sofie-automation/live-status-gateway-api/dist'
