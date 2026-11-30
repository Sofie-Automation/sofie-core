import { Logger } from 'winston'
import { CoreHandler } from '../coreHandler.js'
import { PublicationCollection } from '../publicationCollection.js'
import { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { PieceInstance } from '@sofie-automation/corelib/dist/dataModel/PieceInstance'
import { CustomCollectionName } from '@sofie-automation/corelib/dist/dataModel/Collections'
import areElementsShallowEqual from '@sofie-automation/shared-lib/dist/lib/isShallowEqual'
import _ from 'underscore'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import { PartInstanceId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import {
	createPartCurrentTimes,
	PieceInstanceWithTimings,
	processAndPrunePieceInstanceTimings,
	resolvePrunedPieceInstance,
} from '@sofie-automation/corelib/dist/playout/processAndPrune'
import { ShowStyleBaseExt } from './showStyleBaseHandler.js'
import { SourceLayers } from '@sofie-automation/corelib/dist/dataModel/ShowStyleBase'
import { SelectedPartInstances } from './partInstancesHandler.js'
import { DBPartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import { arePropertiesDeepEqual } from '../helpers/equality.js'
import { CollectionHandlers } from '../liveStatusServer.js'
import type { ReadonlyDeep } from 'type-fest'
import { PickKeys } from '@sofie-automation/shared-lib/dist/lib/types'
import { getPreviousPartInstanceEndTime } from '@sofie-automation/corelib/dist/playout/timings'

const PLAYLIST_KEYS = [
	'_id',
	'activationId',
	'currentPartInfo',
	'nextPartInfo',
	'previousPartsInfo',
	'rundownIdsInOrder',
] as const
type Playlist = PickKeys<DBRundownPlaylist, typeof PLAYLIST_KEYS>

const PART_INSTANCES_KEYS = ['previous', 'current'] as const
type PartInstances = PickKeys<SelectedPartInstances, typeof PART_INSTANCES_KEYS>

const SHOW_STYLE_BASE_KEYS = ['sourceLayers'] as const
type ShowStyle = PickKeys<ShowStyleBaseExt, typeof SHOW_STYLE_BASE_KEYS>

export type PieceInstanceMin = Omit<ReadonlyDeep<PieceInstance>, 'reportedStartedPlayback' | 'reportedStoppedPlayback'>

export interface SelectedPieceInstances {
	// Pieces reported by the Playout Gateway as active
	active: PieceInstanceMin[]

	// Pieces present in the current part instance
	currentPartInstance: PieceInstanceMin[]

	// Pieces present in the next part instance
	nextPartInstance: PieceInstanceMin[]
}

export class PieceInstancesHandler extends PublicationCollection<
	SelectedPieceInstances,
	CorelibPubSub.uiPieceInstances,
	CustomCollectionName.UIPieceInstances
> {
	private _currentPlaylist: Playlist | undefined
	private _partInstanceIds: PartInstanceId[] = []
	private _sourceLayers: SourceLayers = {}
	private _partInstances: PartInstances | undefined
	private _previousPartStopTimer: NodeJS.Timeout | undefined

	constructor(logger: Logger, coreHandler: CoreHandler) {
		super(CustomCollectionName.UIPieceInstances, CorelibPubSub.uiPieceInstances, logger, coreHandler)
		this._collectionData = {
			active: [],
			currentPartInstance: [],
			nextPartInstance: [],
		}
	}

	init(handlers: CollectionHandlers): void {
		super.init(handlers)

		handlers.playlistHandler.subscribe(this.onPlaylistUpdate, PLAYLIST_KEYS)
		handlers.partInstancesHandler.subscribe(this.onPartInstancesUpdate, PART_INSTANCES_KEYS)
		handlers.showStyleBaseHandler.subscribe(this.onShowStyleBaseUpdate, SHOW_STYLE_BASE_KEYS)
	}

	protected changed(): void {
		this.updateAndNotify()
	}

	private processAndPrunePieceInstanceTimings(
		partInstance: DBPartInstance | undefined,
		pieceInstances: PieceInstance[],
		filterActive: boolean
	): PieceInstanceWithTimings[] {
		// Approximate when 'now' is in the PartInstance, so that any adlibbed Pieces will be timed roughly correctly
		const partTimes = createPartCurrentTimes(Date.now(), partInstance?.timings?.plannedStartedPlayback)

		const prunedPieceInstances = processAndPrunePieceInstanceTimings(
			this._sourceLayers,
			pieceInstances,
			partTimes,
			false
		)
		if (!filterActive) return prunedPieceInstances

		return prunedPieceInstances.filter((pieceInstance) => {
			const resolvedPieceInstance = resolvePrunedPieceInstance(partTimes, pieceInstance)

			return (
				resolvedPieceInstance.resolvedStart <= partTimes.nowInPart &&
				(resolvedPieceInstance.resolvedDuration == null ||
					resolvedPieceInstance.resolvedStart + resolvedPieceInstance.resolvedDuration >
						partTimes.nowInPart) &&
				pieceInstance.piece.virtual !== true &&
				pieceInstance.disabled !== true
			)
		})
	}

	private updateCollectionData(): boolean {
		if (!this._collectionData) return false
		const collection = this.getCollectionOrFail()

		const now = Date.now()

		const inCurrentPartInstance = this._currentPlaylist?.currentPartInfo?.partInstanceId
			? this.processAndPrunePieceInstanceTimings(
					this._partInstances?.current,
					collection.find({ partInstanceId: this._currentPlaylist.currentPartInfo.partInstanceId }),
					true
				)
			: []

		// previousPartsInfo is NOT a list of parts that are still playing: the job-worker always keeps at least one
		// entry there (for the timeline), even once that part has stopped. And filterActive only judges a piece
		// against its own part's timing, so an open-ended or infinite piece would never end. So only include the
		// pieces of the previous parts which are still playing (e.g. overlapping the current part during a transition)
		const { playingPartInstances, nextStopTime } = this.getPlayingPreviousPartInstances(now)
		// Infinites continued into the current part are on air from there, like the timeline does
		const currentInfiniteInstanceIds = new Set(
			inCurrentPartInstance.map((pieceInstance) => pieceInstance.infinite?.infiniteInstanceId).filter(Boolean)
		)
		const inPreviousPartInstances: PieceInstanceWithTimings[] = playingPartInstances.flatMap((partInstance) =>
			this.processAndPrunePieceInstanceTimings(
				partInstance,
				collection.find({ partInstanceId: partInstance._id }),
				true
			).filter(
				(pieceInstance) =>
					!pieceInstance.infinite ||
					!currentInfiniteInstanceIds.has(pieceInstance.infinite.infiniteInstanceId)
			)
		)
		this.schedulePreviousPartStop(nextStopTime, now)
		const inNextPartInstance = this._currentPlaylist?.nextPartInfo?.partInstanceId
			? this.processAndPrunePieceInstanceTimings(
					undefined,
					collection.find({ partInstanceId: this._currentPlaylist.nextPartInfo.partInstanceId }),
					false
				)
			: []

		const active = [...inCurrentPartInstance, ...inPreviousPartInstances]

		let hasAnythingChanged = false
		if (!_.isEqual(this._collectionData.active, active)) {
			this._collectionData.active = active
			hasAnythingChanged = true
		}
		if (
			this._collectionData.currentPartInstance.length !== inCurrentPartInstance.length ||
			this._collectionData.currentPartInstance.some((pieceInstance, index) => {
				return !arePropertiesDeepEqual<PieceInstanceWithTimings>(inCurrentPartInstance[index], pieceInstance, [
					'plannedStartedPlayback',
					'plannedStoppedPlayback',
					'reportedStartedPlayback',
					'reportedStoppedPlayback',
					'resolvedEndCap',
					'priority',
				])
			})
		) {
			this._logger.debug('xcur', { prev: this._collectionData.currentPartInstance, cur: inCurrentPartInstance })
			this._collectionData.currentPartInstance = inCurrentPartInstance
			hasAnythingChanged = true
		}
		if (
			this._collectionData.nextPartInstance.length !== inNextPartInstance.length ||
			this._collectionData.nextPartInstance.some((pieceInstance, index) => {
				return !arePropertiesDeepEqual<PieceInstanceWithTimings>(inNextPartInstance[index], pieceInstance, [
					'plannedStartedPlayback',
					'plannedStoppedPlayback',
					'reportedStartedPlayback',
					'reportedStoppedPlayback',
					'resolvedEndCap',
					'priority',
				])
			})
		) {
			this._collectionData.nextPartInstance = inNextPartInstance
			hasAnythingChanged = true
		}
		return hasAnythingChanged
	}

	/**
	 * Find the previous PartInstances which are still playing at `now`, and the earliest time at which one of them
	 * will stop playing
	 */
	private getPlayingPreviousPartInstances(now: number): {
		playingPartInstances: DBPartInstance[]
		nextStopTime: number | undefined
	} {
		const previousPartsInfo = this._currentPlaylist?.previousPartsInfo ?? []
		const partInstancesById = new Map<PartInstanceId, DBPartInstance>(
			this._partInstances?.previous.map((partInstance) => [partInstance._id, partInstance]) ?? []
		)
		const currentPartInstance =
			this._partInstances?.current &&
			this._partInstances.current._id === this._currentPlaylist?.currentPartInfo?.partInstanceId
				? this._partInstances.current
				: undefined

		const playingPartInstances: DBPartInstance[] = []
		let nextStopTime: number | undefined
		previousPartsInfo.forEach((info, i) => {
			const partInstance = partInstancesById.get(info.partInstanceId)
			if (!partInstance?.timings?.plannedStartedPlayback) return // Unknown, or never on air

			// The PartInstance which was taken to from this one
			const takenToPartInstance =
				i === 0 ? currentPartInstance : partInstancesById.get(previousPartsInfo[i - 1].partInstanceId)

			const stopTime = getPreviousPartInstanceEndTime(takenToPartInstance)
			if (stopTime === undefined) {
				// The take hasn't gone on air yet, so this part is still playing. Its stop time will be known once it does
				playingPartInstances.push(partInstance)
			} else if (stopTime > now) {
				playingPartInstances.push(partInstance)
				if (nextStopTime === undefined || stopTime < nextStopTime) nextStopTime = stopTime
			}
		})
		return { playingPartInstances, nextStopTime }
	}

	/** Re-evaluate the active pieces once the next previous part stops playing, as no other update may arrive then */
	private schedulePreviousPartStop(stopTime: number | undefined, now: number) {
		this.clearPreviousPartStopTimer()
		if (stopTime === undefined) return
		this._previousPartStopTimer = setTimeout(() => {
			this._previousPartStopTimer = undefined
			this.updateAndNotify()
		}, stopTime - now)
	}

	private clearPreviousPartStopTimer() {
		if (this._previousPartStopTimer) clearTimeout(this._previousPartStopTimer)
		this._previousPartStopTimer = undefined
	}

	protected stopSubscription(): void {
		this.clearPreviousPartStopTimer()
		super.stopSubscription()
	}

	close(): void {
		this.clearPreviousPartStopTimer()
		super.close()
	}

	private clearCollectionData() {
		if (!this._collectionData) return
		this._collectionData.active = []
		this._collectionData.currentPartInstance = []
		this._collectionData.nextPartInstance = []
	}

	private onShowStyleBaseUpdate = (showStyleBase: ShowStyle | undefined): void => {
		this.logUpdateReceived('showStyleBase')
		this._sourceLayers = showStyleBase?.sourceLayers ?? {}
		this.updateAndNotify()
	}

	private onPartInstancesUpdate = (partInstances: PartInstances | undefined): void => {
		this.logUpdateReceived('partInstances')
		this._partInstances = partInstances
		this.updateAndNotify()
	}

	private onPlaylistUpdate = (playlist: Playlist | undefined): void => {
		this.logUpdateReceived('playlist', `rundownPlaylistId ${playlist?._id}, active ${!!playlist?.activationId}`)

		const prevPartInstanceIds = this._partInstanceIds
		const prevPlaylist = this._currentPlaylist

		this._currentPlaylist = playlist

		this._partInstanceIds = this._currentPlaylist
			? _.compact(
					[
						...(this._currentPlaylist.previousPartsInfo ?? []).map((info) => info.partInstanceId),
						this._currentPlaylist.nextPartInfo?.partInstanceId,
						this._currentPlaylist.currentPartInfo?.partInstanceId,
					].sort()
				)
			: []
		if (this._currentPlaylist && this._partInstanceIds.length && this._currentPlaylist?.activationId) {
			const sameSubscription =
				areElementsShallowEqual(this._partInstanceIds, prevPartInstanceIds) &&
				areElementsShallowEqual(
					prevPlaylist?.rundownIdsInOrder ?? [],
					this._currentPlaylist.rundownIdsInOrder
				) &&
				prevPlaylist?.activationId === this._currentPlaylist?.activationId
			if (!sameSubscription) {
				this.setupSubscription(this._currentPlaylist.rundownIdsInOrder, this._partInstanceIds, null, {})
			} else if (this._subscriptionId) {
				this.updateAndNotify()
			} else {
				this.clearAndNotify()
			}
		} else {
			this.stopSubscription()
			this.clearAndNotify()
		}
	}

	private clearAndNotify() {
		this.clearCollectionData()
		this.notify(this._collectionData)
	}

	private updateAndNotify() {
		const hasAnythingChanged = this.updateCollectionData()
		if (hasAnythingChanged) {
			this.notify(this._collectionData)
		}
	}
}
