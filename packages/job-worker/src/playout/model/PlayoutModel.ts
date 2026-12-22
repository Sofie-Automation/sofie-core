import type {
	BucketAdLibId,
	PartId,
	PartInstanceId,
	PieceId,
	PieceInstanceId,
	RundownId,
	RundownPlaylistActivationId,
	RundownPlaylistId,
	SegmentId,
	SegmentPlayoutId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { BrandingChangeTarget, Time } from '@sofie-automation/blueprints-integration'
import type { BaseModel } from '../../modelBase.js'
import type {
	ABSessionAssignments,
	ABSessionInfo,
	DBRundownPlaylist,
	QuickLoopMarker,
	RundownHoldState,
} from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import type { RundownTTimer } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/TTimers'
import type { ReadonlyDeep } from 'type-fest'
import type { StudioPlayoutModelBase, StudioPlayoutModelBaseReadonly } from '../../studio/model/StudioPlayoutModel.js'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import type { PieceInstance, PieceInstancePiece } from '@sofie-automation/corelib/dist/dataModel/PieceInstance'
import type { PlaylistLock } from '../../jobs/lock.js'
import type { PlayoutRundownModel } from './PlayoutRundownModel.js'
import type { PlayoutSegmentModel } from './PlayoutSegmentModel.js'
import type { PlayoutPartInstanceModel } from './PlayoutPartInstanceModel.js'
import type { PeripheralDevice } from '@sofie-automation/corelib/dist/dataModel/PeripheralDevice'
import type { DBRundown } from '@sofie-automation/corelib/dist/dataModel/Rundown'
import type { PlayoutPieceInstanceModel } from './PlayoutPieceInstanceModel.js'
import type { PieceInstanceWithTimings } from '@sofie-automation/corelib/dist/playout/processAndPrune'
import type { PartCalculatedTimings } from '@sofie-automation/corelib/dist/playout/timings'
import type { INotificationsModel } from '../../notifications/NotificationsModel.js'

export type DeferredFunction = (playoutModel: PlayoutModel) => void | Promise<void>
export type DeferredAfterSaveFunction = (playoutModel: PlayoutModelReadonly) => void | Promise<void>

/**
 * A lightweight version of the `PlayoutModel`, used to perform some pre-checks before loading the full model
 *
 * This represents a `RundownPlaylist` in a `Studio`, in a minimal readonly fashion
 */
export interface PlayoutModelPreInit {
	/**
	 * The Id of the RundownPlaylist this PlayoutModel operates for
	 */
	readonly playlistId: RundownPlaylistId
	/**
	 * Reference to the lock for the RundownPlaylist
	 */
	readonly playlistLock: PlaylistLock

	/**
	 * All of the PeripheralDevices that belong to the Studio of this RundownPlaylist
	 */
	readonly peripheralDevices: ReadonlyDeep<PeripheralDevice[]>

	/**
	 * The RundownPlaylist this PlayoutModel operates for
	 */
	readonly playlist: ReadonlyDeep<DBRundownPlaylist>
	/**
	 * The unwrapped Rundowns in this RundownPlaylist, sorted in order specified by RundownPlaylist
	 */
	readonly rundowns: ReadonlyDeep<DBRundown[]>

	/**
	 * Get a Rundown which belongs to this RundownPlaylist
	 * @param id Id of the Rundown
	 */
	getRundown(id: RundownId): DBRundown | undefined
}

/**
 * A readonly version of the `PlayoutModel`
 *
 * This represents a `RundownPlaylist` and its content in a `Studio`, in a readonly fashion
 */
export interface PlayoutModelReadonly extends StudioPlayoutModelBaseReadonly {
	/**
	 * The Id of the RundownPlaylist this PlayoutModel operates for
	 */
	readonly playlistId: RundownPlaylistId
	/**
	 * Reference to the lock for the RundownPlaylist
	 */
	readonly playlistLock: PlaylistLock

	/**
	 * The RundownPlaylist this PlayoutModel operates for
	 */
	get playlist(): ReadonlyDeep<DBRundownPlaylist>
	/**
	 * The Rundowns in this RundownPlaylist
	 */
	get rundowns(): readonly PlayoutRundownModel[]

	/**
	 * All of the loaded PartInstances which are not one of the Previous, Current or Next
	 * This may or may not contain all PartInstances from the RundownPlaylist, depending on implementation.
	 * At a minimum it will contain all PartInstances from the Segments of the previous, current and next PartInstances
	 */
	get olderPartInstances(): PlayoutPartInstanceModel[]
	/**
	 * The most recently played PartInstance (index 0 of previousPartsInfo), if any.
	 * Convenience accessor; use `previousPartInstances` when you need the full chain.
	 */
	get previousPartInstance(): PlayoutPartInstanceModel | null
	/**
	 * All previously-played PartInstances that are still contributing to the timeline due to
	 * keepalive / postroll / preroll overlap.
	 * Ordered most-recent-first, mirroring `playlist.previousPartsInfo`:
	 * index 0 is the part most recently taken from (same as `previousPartInstance`),
	 * index 1 the one before that, and so on.
	 */
	get previousPartInstances(): PlayoutPartInstanceModel[]
	/**
	 * The PartInstance currently being played, if any
	 */
	get currentPartInstance(): PlayoutPartInstanceModel | null
	/**
	 * The PartInstance which is next to be played, if any
	 */
	get nextPartInstance(): PlayoutPartInstanceModel | null

	/**
	 * The Branding a PartInstance created now would be played with.
	 * This follows the current PartInstance, so that a Branding chosen during playout is retained across takes.
	 * Only when no PartInstance is selected does this fall back to the Branding chosen during ingest.
	 *
	 * Use this to resolve Parts and Pieces which have no PartInstance of their own yet, such as those lookahead
	 * searches ahead into.
	 */
	getBrandingForNewPartInstance(): string | null
	/**
	 * Ids of all previous, current and next PartInstances (includes all entries of previousPartsInfo)
	 */
	get selectedPartInstanceIds(): PartInstanceId[]
	/**
	 * All previous, current and next PartInstances
	 */
	get selectedPartInstances(): PlayoutPartInstanceModel[]
	/**
	 * All of the loaded PartInstances
	 * This may or may not contain all PartInstances from the RundownPlaylist, depending on implementation.
	 * At a minimum it will contain all PartInstances from the Segments of the previous, current and next PartInstances
	 */
	get loadedPartInstances(): PlayoutPartInstanceModel[]
	/**
	 * All of the loaded PartInstances, sorted by order of playback
	 */
	get sortedLoadedPartInstances(): PlayoutPartInstanceModel[]
	/**
	 * Get a PartInstance which belongs to this RundownPlaylist
	 * @param id Id of the PartInstance
	 */
	getPartInstance(partInstanceId: PartInstanceId): PlayoutPartInstanceModel | undefined

	/**
	 * Search for a Part through the whole RundownPlaylist
	 * @param id Id of the Part
	 */
	findPart(id: PartId): ReadonlyDeep<DBPart> | undefined
	/**
	 * Collect all Parts in the RundownPlaylist, and return them sorted by the Segment and Part ranks
	 */
	getAllOrderedParts(): ReadonlyDeep<DBPart>[]

	/**
	 * Search for a Segment through the whole RundownPlaylist
	 * @param id Id of the Segment
	 */
	findSegment(id: SegmentId): ReadonlyDeep<PlayoutSegmentModel> | undefined
	/**
	 * Collect all Segments in the RundownPlaylist, and return them sorted by their ranks
	 */
	getAllOrderedSegments(): ReadonlyDeep<PlayoutSegmentModel>[]

	/**
	 * Get a Rundown which belongs to this RundownPlaylist
	 * @param id Id of the Rundown
	 */
	getRundown(id: RundownId): PlayoutRundownModel | undefined
	/**
	 * Get the Ids of the Rundowns in this RundownPlaylist
	 */
	getRundownIds(): RundownId[]

	/**
	 * Returns any segmentId's that are found between 2 quickloop markers, none will be returned if
	 * the end is before the start.
	 * @param start A quickloop marker
	 * @param end A quickloop marker
	 */
	getSegmentsBetweenQuickLoopMarker(start: QuickLoopMarker, end: QuickLoopMarker): SegmentId[]

	/**
	 * Returns any segmentId's that are found between 2 quickloop markers, none will be returned if
	 * the end is before the start.
	 * @param start A quickloop marker
	 * @param end A quickloop marker
	 */
	getPartsBetweenQuickLoopMarker(
		start: QuickLoopMarker,
		end: QuickLoopMarker
	): { parts: PartId[]; segments: SegmentId[] }

	/**
	 * Search for a PieceInstance in the RundownPlaylist
	 * @param id Id of the PieceInstance
	 * @returns The found PieceInstance and its parent PartInstance
	 */
	findPieceInstance(
		id: PieceInstanceId
	): { partInstance: PlayoutPartInstanceModel; pieceInstance: PlayoutPieceInstanceModel } | undefined
}

/**
 * A view of a `RundownPlaylist` and its content in a `Studio`
 */
export interface PlayoutModel extends PlayoutModelReadonly, StudioPlayoutModelBase, BaseModel, INotificationsModel {
	/**
	 * Temporary hack for debug logging
	 */
	get hackDeletedPartInstanceIds(): PartInstanceId[]

	/**
	 * Set the RundownPlaylist as activated (or reactivate)
	 * @param rehearsal Whether to activate in rehearsal mode
	 * @returns Id of this activation
	 */
	activatePlaylist(rehearsal: boolean): RundownPlaylistActivationId

	/**
	 * Update the active state of a RouteSet
	 * @param routeSetId
	 * @param isActive
	 * @returns Whether the change may affect timeline generation
	 */
	switchRouteSet(routeSetId: string, isActive: boolean | 'toggle'): boolean

	/**
	 * Clear the currently selected PartInstances, so that nothing is selected for playback
	 */
	clearSelectedPartInstances(): void

	/**
	 * Clear the currently selected previousPartInstance.
	 * This can be useful if it references a Rundown that has been removed from the Playlist
	 */
	clearPreviousPartInstances(): void

	/**
	 * Insert an adlibbed PartInstance into the RundownPlaylist
	 * @param part Part to insert
	 * @param pieces Planned Pieces to insert into Part
	 * @param fromAdlibId Id of the source Adlib, if any
	 * @param infinitePieceInstances Infinite PieceInstances to be continued
	 * @returns The inserted PlayoutPartInstanceModel
	 */
	createAdlibbedPartInstance(
		part: DBPart,
		pieces: Omit<PieceInstancePiece, 'startPartId'>[],
		fromAdlibId: PieceId | BucketAdLibId | undefined,
		infinitePieceInstances: PieceInstance[]
	): PlayoutPartInstanceModel

	/**
	 * Insert a planned PartInstance into the RundownPlaylist
	 * Future: This needs refactoring to take Pieces not PieceInstances
	 * @param nextPart Part to insert
	 * @param pieceInstances All the PieceInstances to insert
	 * @returns The inserted PlayoutPartInstanceModel
	 */
	createInstanceForPart(nextPart: ReadonlyDeep<DBPart>, pieceInstances: PieceInstance[]): PlayoutPartInstanceModel

	/**
	 * Insert an adlibbed PartInstance into the AdlibTesting Segment of a Rundown in this RundownPlaylist
	 * @param rundown Rundown to insert for
	 * @param part Part to insert
	 * @returns The inserted PlayoutPartInstanceModel
	 */
	createAdlibTestingPartInstance(
		rundown: PlayoutRundownModel,
		part: Omit<DBPart, 'segmentId' | 'rundownId'>
	): PlayoutPartInstanceModel

	/**
	 * Cycle the selected PartInstances
	 * The current will become the previous, the next will become the current, and there will be no next PartInstance.
	 */
	cycleSelectedPartInstances(): void

	/**
	 * Update loop markers anytime something significant occurs that could result in entering or exiting the mode.
	 */
	updateQuickLoopState(): void

	/*
	 * Reset the hold state to a base state
	 */
	resetHoldState(): void

	/**
	 * Set the RundownPlaylist as deactivated
	 */
	deactivatePlaylist(): void

	/**
	 * Queue a `PartInstanceTimingEvent` to be performed upon completion of this Playout operation
	 * @param partInstanceId Id of the PartInstance the event is in relation to
	 */
	queuePartInstanceTimingEvent(partInstanceId: PartInstanceId): void

	/**
	 * Drop stale entries from `previousPartsInfo` that are no longer contributing to the timeline.
	 * An entry is dropped when its timeline group end time — derived from the reference part's
	 * `partPlayoutTimings.fromPartRemaining` and `plannedStartedPlayback` — is already before `now`.
	 * If timing data is unavailable for a reference part, the entry is kept (safe default).
	 * At least one entry is always retained so consumers can still read `previousPartInstance[0]`.
	 * The list is also capped at a maximum length to prevent unbounded growth.
	 * @param now The current wall-clock time; provided by the caller so this method remains pure.
	 */
	prunePreviousPartInstances(now: Time): void

	/**
	 * Remove all loaded PartInstances marked as `rehearsal` from this RundownPlaylist
	 */
	removeAllRehearsalPartInstances(): void

	/**
	 * Remove any untaken PartInstances from this RundownPlaylist
	 * This ignores any which are a selected PartInstance
	 */
	removeUntakenPartInstances(): void

	/**
	 * Reset the playlist for playout
	 */
	resetPlaylist(regenerateActivationId: boolean): void

	/**
	 * Update the HOLD state of the RundownPlaylist
	 * @param newState New HOLD state
	 */
	setHoldState(newState: RundownHoldState): void

	/**
	 * Store the persistent results of the AB playback resolving
	 * @param assignedAbSessions The applied AB sessions
	 * @param trackedAbSessions The known AB sessions
	 */
	setAbResolvingState(
		assignedAbSessions: Record<string, ABSessionAssignments>,
		trackedAbSessions: ABSessionInfo[]
	): void

	/**
	 * Store the blueprint private persistent state
	 * @param persistentState Blueprint owned state
	 */
	setBlueprintPrivatePersistentState(persistentState: unknown | undefined): void

	/**
	 * Store the blueprint public persistent state
	 * @param persistentState Blueprint owned state
	 */
	setBlueprintPublicPersistentState(persistentState: unknown | undefined): void

	/**
	 * Set a PartInstance as the nexted PartInstance
	 * @param partInstance PartInstance to be set as next, or none
	 * @param setManually Whether this was specified by the user
	 * @param consumesQueuedSegmentId Whether this consumes the `queuedSegment` property of the RundownPlaylist
	 * @param nextTimeOffset The time offset of the next line
	 */
	setPartInstanceAsNext(
		partInstance: PlayoutPartInstanceModel | null,
		setManually: boolean,
		consumesQueuedSegmentId: boolean,
		nextTimeOffset?: number
	): void

	/**
	 * Set the Branding selected for the current and/or next PartInstance
	 * Note: this does nothing for a target which has no PartInstance selected
	 * @param target Which of the selected PartInstances to apply this to
	 * @param brandingId Id of the Branding to select, or null to select no Branding
	 */
	setBranding(target: BrandingChangeTarget, brandingId: string | null): void

	/**
	 * Set a Segment as queued, indicating it should be played after the current Segment
	 * @param segment Segment to set as queued, or none
	 */
	setQueuedSegment(segment: PlayoutSegmentModel | null): void

	/**
	 * Track a Rundown as having started playback
	 * @param rundownId Id of the Rundown
	 * @param timestamp Timestamp playback started
	 */
	setRundownStartedPlayback(rundownId: RundownId, timestamp: number): void

	/**
	 * Track a Segment as having started playback
	 * @param segmentPlayoutId Playout id of the Segment
	 * @param timestamp Timestamp playback started
	 */
	setSegmentStartedPlayback(segmentPlayoutId: SegmentPlayoutId, timestamp: number): void

	/**
	 * Set or clear a QuickLoop Marker
	 * @param type
	 * @param marker
	 */
	setQuickLoopMarker(type: 'start' | 'end', marker: QuickLoopMarker | null): void

	/**
	 * Update a T-timer
	 * @param timer Timer properties
	 */
	updateTTimer(timer: RundownTTimer): void

	/**
	 * Calculate the timings of the transition between two PartInstances
	 * @param fromPartInstance The PartInstance being taken out of
	 * @param toPartInstance The PartInstance being taken into
	 * @param toPieceInstances The PieceInstances of the PartInstance being taken into
	 * @param isAutoNext Whether the transition is an autonext, rather than a manual take
	 */
	calculatePartTimings(
		fromPartInstance: PlayoutPartInstanceModel | null,
		toPartInstance: PlayoutPartInstanceModel,
		toPieceInstances: PieceInstanceWithTimings[],
		isAutoNext: boolean
	): PartCalculatedTimings

	/**
	 * Return an expected "now" value (i.e. the closest moment in time that can be safely addressed),
	 * considering any playout latency. Every call will return a value greater or equal than previous,
	 * meaning that this function is monotonic.
	 */
	getNowInPlayout(): Time

	/**
	 * Mark the playlist as needing a timeline update.
	 * The timeline will be generated and published when model is ready to be saved.
	 */
	markTimelineNeedsUpdate(): void

	/** Lifecycle */

	/**
	 * @deprecated
	 * Defer some code to be run before the data is saved
	 */
	deferBeforeSave(fcn: DeferredFunction): void
	/**
	 * @deprecated
	 * Defer some code to be run after the data is saved
	 */
	deferAfterSave(fcn: DeferredAfterSaveFunction): void
}
