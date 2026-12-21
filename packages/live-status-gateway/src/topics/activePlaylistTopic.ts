import type { Logger } from 'winston'
import type { WebSocket } from 'ws'
import { unprotectString } from '@sofie-automation/shared-lib/dist/lib/protectedString'
import {
	type DBRundownPlaylist,
	type QuickLoopMarker,
	QuickLoopMarkerType,
} from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import type { RundownTTimer } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/TTimers'
import type { DBPartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import { assertNever, literal } from '@sofie-automation/shared-lib/dist/lib/lib'
import type { SelectedPartInstances } from '../collections/partInstancesHandler.js'
import type { ShowStyleBaseExt } from '../collections/showStyleBaseHandler.js'
import { WebSocketTopicBase, type WebSocketTopic } from '../wsHandler.js'
import { calculateCurrentSegmentTiming } from './helpers/segmentTiming.js'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import _ from 'underscore'
import { calculateCurrentPartTiming } from './helpers/partTiming.js'
import type { PlaylistTimingStates } from '../collections/playlistTimingStatesHandler.js'
import type { PlaylistTimingStateDoc } from '@sofie-automation/corelib/dist/dataModel/TimingState'
import { getCurrentSegmentParts } from './helpers/segmentParts.js'
import type { SelectedPieceInstances, PieceInstanceMin } from '../collections/pieceInstancesHandler.js'
import { toPieceStatus } from './helpers/pieceStatus.js'
import type { DBSegment } from '@sofie-automation/corelib/dist/dataModel/Segment'
import { PlaylistTimingType } from '@sofie-automation/blueprints-integration'
import { normalizeArray } from '@sofie-automation/corelib/dist/lib'
import {
	type PartStatus,
	type CurrentPartStatus,
	type CurrentSegment,
	type ActivePlaylistEvent,
	ActivePlaylistTimingMode,
	type ActivePlaylistQuickLoop,
	type QuickLoopMarker as QuickLoopMarkerStatus,
	QuickLoopMarkerType as QuickLoopMarkerStatusType,
	type TTimerStatus,
	type TTimerIndex,
	type TimerModeCountdown,
	type TimerModeFreeRun,
	type TimerModeTimeOfDay,
	type TimerStateRunning,
	type TimerStatePaused,
} from '@sofie-automation/live-status-gateway-api'

import type { CollectionHandlers } from '../liveStatusServer.js'
import areElementsShallowEqual from '@sofie-automation/shared-lib/dist/lib/isShallowEqual'
import type { Complete, PickKeys } from '@sofie-automation/shared-lib/dist/lib/types'

// Union types for timer modes and states (not exported from API package)
type TimerMode = TimerModeCountdown | TimerModeFreeRun | TimerModeTimeOfDay
type TimerState = TimerStateRunning | TimerStatePaused

const THROTTLE_PERIOD_MS = 100

const PLAYLIST_KEYS = [
	'_id',
	'externalId',
	'activationId',
	'name',
	'rundownIdsInOrder',
	'publicData',
	'publicPlayoutPersistentState',
	'currentPartInfo',
	'nextPartInfo',
	'timing',
	'startedPlayback',
	'quickLoop',
	'tTimers',
] as const
type Playlist = PickKeys<DBRundownPlaylist, typeof PLAYLIST_KEYS>

const PART_INSTANCES_KEYS = ['current', 'next', 'inCurrentSegment', 'firstInSegmentPlayout'] as const
type PartInstances = PickKeys<SelectedPartInstances, typeof PART_INSTANCES_KEYS>

const PIECE_INSTANCES_KEYS = ['currentPartInstance', 'nextPartInstance'] as const
type PieceInstances = PickKeys<SelectedPieceInstances, typeof PIECE_INSTANCES_KEYS>

const SEGMENT_KEYS = ['_id', 'segmentTiming'] as const
type Segment = PickKeys<DBSegment, typeof SEGMENT_KEYS>

export class ActivePlaylistTopic extends WebSocketTopicBase implements WebSocketTopic {
	private _activePlaylist: Playlist | undefined
	private _currentPartInstance: DBPartInstance | undefined
	private _nextPartInstance: DBPartInstance | undefined
	private _partInstancesInCurrentSegment: DBPartInstance[] = []
	private _partsBySegmentId: Record<string, DBPart[]> = {}
	private _partsById: Record<string, DBPart | undefined> = {}
	private _segmentsById: Record<string, DBSegment | undefined> = {}
	private _pieceInstancesInCurrentPartInstance: PieceInstanceMin[] | undefined
	private _pieceInstancesInNextPartInstance: PieceInstanceMin[] | undefined
	private _showStyleBaseExt: ShowStyleBaseExt | undefined
	private _currentSegment: Segment | undefined
	private _timingStates: PlaylistTimingStates | undefined

	constructor(logger: Logger, handlers: CollectionHandlers) {
		super(ActivePlaylistTopic.name, logger, THROTTLE_PERIOD_MS)

		handlers.playlistHandler.subscribe(this.onPlaylistUpdate, PLAYLIST_KEYS)
		handlers.playlistTimingStatesHandler.subscribe(this.onTimingStatesUpdate)
		handlers.partsHandler.subscribe(this.onPartsUpdate)
		handlers.partInstancesHandler.subscribe(this.onPartInstancesUpdate, PART_INSTANCES_KEYS)
		handlers.pieceInstancesHandler.subscribe(this.onPieceInstancesUpdate, PIECE_INSTANCES_KEYS)
		handlers.showStyleBaseHandler.subscribe(this.onShowStyleBaseUpdate)
		handlers.segmentHandler.subscribe(this.onSegmentUpdate, SEGMENT_KEYS)
		handlers.segmentsHandler.subscribe(this.onSegmentsUpdate)
	}

	sendStatus(subscribers: Iterable<WebSocket>): void {
		if (this.isDataInconsistent()) {
			// data is inconsistent, let's wait
			this._logger.debug('Encountered inconsistent data.')
			return
		}

		// one instant for the whole message, so its timestamps agree with each other
		const now = Date.now()

		const currentPart = this._currentPartInstance ? this._currentPartInstance.part : null
		const nextPart = this._nextPartInstance ? this._nextPartInstance.part : null
		const currentSegmentParts =
			(currentPart && this._partsBySegmentId[unprotectString(currentPart.segmentId)]) ?? []
		const playlistTiming = this.getPlaylistTimingState()

		const message = this._activePlaylist
			? literal<Complete<ActivePlaylistEvent>>({
					event: 'activePlaylist',
					id: unprotectString(this._activePlaylist._id),
					externalId: this._activePlaylist.externalId,
					name: this._activePlaylist.name,
					rundownIds: this._activePlaylist.rundownIdsInOrder.map((r) => unprotectString(r)),
					currentPart:
						this._currentPartInstance && currentPart
							? literal<CurrentPartStatus>({
									id: unprotectString(currentPart._id),
									name: currentPart.title,
									autoNext: currentPart.autoNext,
									createdByAdLib: this._currentPartInstance.orphaned === 'adlib-part',
									segmentId: unprotectString(currentPart.segmentId),
									timing: calculateCurrentPartTiming(
										this._currentPartInstance,
										this._timingStates?.parts.get(currentPart._id),
										playlistTiming,
										now
									),
									pieces:
										this._pieceInstancesInCurrentPartInstance?.map((piece) =>
											toPieceStatus(piece, this._showStyleBaseExt)
										) ?? [],
									publicData: currentPart.publicData,
								})
							: null,
					currentSegment:
						this._currentPartInstance && currentPart && this._currentSegment
							? literal<CurrentSegment>({
									id: unprotectString(currentPart.segmentId),
									timing: calculateCurrentSegmentTiming(
										this._currentSegment.segmentTiming,
										this._timingStates?.segments.get(currentPart.segmentId),
										now
									),
									parts: getCurrentSegmentParts(
										this._partInstancesInCurrentSegment,
										currentSegmentParts
									),
								})
							: null,
					nextPart:
						this._nextPartInstance && nextPart
							? literal<PartStatus>({
									id: unprotectString(nextPart._id),
									name: nextPart.title,
									autoNext: nextPart.autoNext,
									createdByAdLib: this._nextPartInstance.orphaned === 'adlib-part',
									segmentId: unprotectString(nextPart.segmentId),
									pieces:
										this._pieceInstancesInNextPartInstance?.map((piece) =>
											toPieceStatus(piece, this._showStyleBaseExt)
										) ?? [],
									publicData: nextPart.publicData,
								})
							: null,
					quickLoop: this.transformQuickLoopStatus(),
					publicData: this._activePlaylist.publicData,
					playoutState: this._activePlaylist.publicPlayoutPersistentState,
					timing: {
						timingMode: translatePlaylistTimingType(this._activePlaylist.timing.type),
						startedPlayback: this._activePlaylist.startedPlayback,
						expectedDurationMs: this._activePlaylist.timing.expectedDuration,
						expectedStart:
							this._activePlaylist.timing.type !== PlaylistTimingType.None
								? this._activePlaylist.timing.expectedStart
								: undefined,
						expectedEnd:
							this._activePlaylist.timing.type !== PlaylistTimingType.None &&
							this._activePlaylist.timing.type !== PlaylistTimingType.Duration
								? this._activePlaylist.timing.expectedEnd
								: undefined,
						// Forwarded as TimerStates for the subscriber to evaluate against its own clock
						remainingDuration: playlistTiming?.remainingDuration ?? null,
						estimatedEnd: playlistTiming?.estimatedEnd ?? null,
						// The publication's overUnder is already the time in hand: positive is ahead of schedule
						timeInHand: playlistTiming?.overUnder ?? null,
					},
					tTimers: this.transformTTimers(this._activePlaylist.tTimers),
				})
			: literal<Complete<ActivePlaylistEvent>>({
					event: 'activePlaylist',
					id: null,
					externalId: null,
					name: '',
					rundownIds: [],
					currentPart: null,
					currentSegment: null,
					nextPart: null,
					quickLoop: undefined,
					publicData: undefined,
					playoutState: undefined,
					timing: {
						timingMode: ActivePlaylistTimingMode.NONE,
						// No playlist is active, so there is nothing to time
						remainingDuration: null,
						estimatedEnd: null,
						timeInHand: null,
					},
					tTimers: this.transformTTimers(null),
				})

		this.sendMessage(subscribers, message)
	}

	private transformQuickLoopStatus(): ActivePlaylistQuickLoop | undefined {
		if (!this._activePlaylist) return

		const quickLoopProps = this._activePlaylist.quickLoop
		if (!quickLoopProps) return undefined

		return {
			locked: quickLoopProps.locked,
			running: quickLoopProps.running,
			start: this.transformQuickLoopMarkerStatus(quickLoopProps.start),
			end: this.transformQuickLoopMarkerStatus(quickLoopProps.end),
		}
	}

	private transformQuickLoopMarkerStatus(marker: QuickLoopMarker | undefined): QuickLoopMarkerStatus | undefined {
		if (!marker) return undefined

		switch (marker.type) {
			case QuickLoopMarkerType.PLAYLIST:
				return {
					markerType: QuickLoopMarkerStatusType.PLAYLIST,
					rundownId: undefined,
					segmentId: undefined,
					partId: undefined,
				}
			case QuickLoopMarkerType.RUNDOWN:
				return {
					markerType: QuickLoopMarkerStatusType.RUNDOWN,
					rundownId: unprotectString(marker.id),
					segmentId: undefined,
					partId: undefined,
				}
			case QuickLoopMarkerType.SEGMENT: {
				const segment = this._segmentsById[unprotectString(marker.id)]

				return {
					markerType: QuickLoopMarkerStatusType.SEGMENT,
					rundownId: unprotectString(segment?.rundownId),
					segmentId: unprotectString(marker.id),
					partId: undefined,
				}
			}
			case QuickLoopMarkerType.PART: {
				const part = this._partsById[unprotectString(marker.id)]

				return {
					markerType: QuickLoopMarkerStatusType.PART,
					rundownId: unprotectString(part?.rundownId),
					segmentId: unprotectString(part?.segmentId),
					partId: unprotectString(marker.id),
				}
			}
			default:
				assertNever(marker)
				return undefined
		}
	}

	private transformTTimers(tTimers: RundownTTimer[] | null | undefined): [TTimerStatus, TTimerStatus, TTimerStatus] {
		// Always return exactly 3 timers
		if (!tTimers || tTimers.length === 0) {
			return [
				{
					index: 1 as TTimerIndex,
					label: '',
					configured: false,
					mode: null,
					state: null,
					projected: null,
					anchorPartId: null,
				},
				{
					index: 2 as TTimerIndex,
					label: '',
					configured: false,
					mode: null,
					state: null,
					projected: null,
					anchorPartId: null,
				},
				{
					index: 3 as TTimerIndex,
					label: '',
					configured: false,
					mode: null,
					state: null,
					projected: null,
					anchorPartId: null,
				},
			]
		}

		return [this.transformTTimer(tTimers[0]), this.transformTTimer(tTimers[1]), this.transformTTimer(tTimers[2])]
	}

	private transformTTimer({ index, label, mode, state, projectedState, anchorPartId }: RundownTTimer): TTimerStatus {
		return {
			index: index as TTimerIndex,
			label,
			configured: !!(mode && state),
			mode: mode as TimerMode | null,
			state: state as TimerState | null,
			projected: projectedState ? (projectedState as TimerState) : null,
			anchorPartId: anchorPartId ? unprotectString(anchorPartId) : null,
		}
	}

	private isDataInconsistent() {
		return (
			this._currentPartInstance?._id !== this._activePlaylist?.currentPartInfo?.partInstanceId ||
			this._currentPartInstance?.segmentId !== this._currentSegment?._id ||
			this._nextPartInstance?._id !== this._activePlaylist?.nextPartInfo?.partInstanceId ||
			(this._pieceInstancesInCurrentPartInstance?.[0] &&
				this._pieceInstancesInCurrentPartInstance?.[0].partInstanceId !== this._currentPartInstance?._id) ||
			(this._pieceInstancesInNextPartInstance?.[0] &&
				this._pieceInstancesInNextPartInstance?.[0].partInstanceId !== this._nextPartInstance?._id)
		)
	}

	/**
	 * The published playlist-level timing, but only if it describes the active playlist: after a
	 * switch of playlist the previous playlist's document can still be held until the new
	 * subscription delivers, and its numbers must not be reported as this playlist's.
	 */
	private getPlaylistTimingState(): PlaylistTimingStateDoc | undefined {
		const playlistTiming = this._timingStates?.playlist
		if (!playlistTiming || !this._activePlaylist) return undefined

		const describesActivePlaylist = playlistTiming.playlistId === this._activePlaylist._id
		return describesActivePlaylist ? playlistTiming : undefined
	}

	private onTimingStatesUpdate = (timingStates: PlaylistTimingStates | undefined): void => {
		this.logUpdateReceived('playlistTimingStates')
		this._timingStates = timingStates
		this.throttledSendStatusToAll()
	}

	private onPlaylistUpdate = (rundownPlaylist: Playlist | undefined): void => {
		this.logUpdateReceived(
			'playlist',
			`rundownPlaylistId ${rundownPlaylist?._id}, activationId ${rundownPlaylist?.activationId}`
		)
		this._activePlaylist = unprotectString(rundownPlaylist?.activationId) ? rundownPlaylist : undefined

		this.throttledSendStatusToAll()
	}

	private onPartsUpdate = (parts: DBPart[] | undefined): void => {
		const previousParts = this._partsBySegmentId
		this._partsBySegmentId = _.groupBy(parts ?? [], 'segmentId')
		this.logUpdateReceived('parts')

		const currentSegmentId = unprotectString(this._currentPartInstance?.segmentId)
		if (
			currentSegmentId &&
			!areElementsShallowEqual(
				previousParts[currentSegmentId] ?? [],
				this._partsBySegmentId[currentSegmentId] ?? []
			)
		) {
			// we have to collect all the parts, but only when those from the current segment change, we should update status
			this.throttledSendStatusToAll()
		}
	}

	private onPartInstancesUpdate = (partInstances: PartInstances | undefined): void => {
		this.logUpdateReceived('partInstances', `${partInstances?.inCurrentSegment.length} instances in segment`)

		if (!partInstances) return
		this._currentPartInstance = partInstances.current
		this._nextPartInstance = partInstances.next
		this._partInstancesInCurrentSegment = partInstances.inCurrentSegment
		this.throttledSendStatusToAll()
	}

	private onPieceInstancesUpdate = (pieceInstances: PieceInstances | undefined): void => {
		this.logUpdateReceived('pieceInstances')
		if (!pieceInstances) return

		this._pieceInstancesInCurrentPartInstance = pieceInstances.currentPartInstance
		this._pieceInstancesInNextPartInstance = pieceInstances.nextPartInstance
		this.throttledSendStatusToAll()
	}

	private onShowStyleBaseUpdate = (showStyleBase: ShowStyleBaseExt | undefined): void => {
		this.logUpdateReceived('showStyleBase')
		this._showStyleBaseExt = showStyleBase
		this.throttledSendStatusToAll()
	}

	private onSegmentUpdate = (segment: Segment | undefined): void => {
		this.logUpdateReceived('segment')
		this._currentSegment = segment
		this.throttledSendStatusToAll()
	}

	private onSegmentsUpdate = (segments: DBSegment[] | undefined): void => {
		this.logUpdateReceived('segments')
		this._segmentsById = segments ? normalizeArray(segments, '_id') : {}
		this.throttledSendStatusToAll() // TODO: can this be smarter?
	}
}

function translatePlaylistTimingType(type: PlaylistTimingType): ActivePlaylistTimingMode {
	switch (type) {
		case PlaylistTimingType.None:
			return ActivePlaylistTimingMode.NONE
		case PlaylistTimingType.BackTime:
			return ActivePlaylistTimingMode.BACK_MINUS_TIME
		case PlaylistTimingType.ForwardTime:
			return ActivePlaylistTimingMode.FORWARD_MINUS_TIME
		case PlaylistTimingType.Duration:
			return ActivePlaylistTimingMode.DURATION
		default:
			assertNever(type)
			// Cast and return the value anyway, so that the application works
			return type as any as ActivePlaylistTimingMode
	}
}
