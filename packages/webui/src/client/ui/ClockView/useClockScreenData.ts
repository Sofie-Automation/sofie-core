import type { DBSegment } from '@sofie-automation/corelib/dist/dataModel/Segment'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import type { DBShowStyleVariant } from '@sofie-automation/corelib/dist/dataModel/ShowStyleVariant'
import type { UIShowStyleBase } from '@sofie-automation/corelib/dist/dataModel/ShowStyleBase'
import type { UIStudio } from '@sofie-automation/corelib/dist/dataModel/Studio'
import type { PartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import type {
	RundownId,
	RundownPlaylistId,
	ShowStyleBaseId,
	StudioId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import { MeteorPubSub } from '@sofie-automation/meteor-lib/dist/api/pubsub'
import { PieceLifespan } from '@sofie-automation/blueprints-integration'
import type { PartUi } from '../SegmentTimeline/SegmentTimelineContainer.js'
import {
	useSubscription,
	useSubscriptionIfEnabled,
	useSubscriptions,
	useTracker,
} from '../../lib/ReactMeteorData/ReactMeteorData.js'
import { RundownUtils } from '../../lib/rundown.js'
import { RundownPlaylistClientUtil } from '../../lib/rundownPlaylistUtil.js'
import { PieceInstances, RundownPlaylists, Rundowns, ShowStyleVariants } from '../../collections/index.js'
import { RundownPlaylistCollectionUtil } from '../../collections/rundownPlaylistUtil.js'
import { UIShowStyleBases, UIStudios } from '../Collections.js'
import { useRundownAndShowStyleIdsForPlaylist } from '../util/useRundownAndShowStyleIdsForPlaylist.js'

export interface ClockScreenProps {
	studioId: StudioId
	playlistId: RundownPlaylistId
}

// TODO: There is also another SegmentUi type. We should look into clearing this up.
export interface ClockScreenSegment extends DBSegment {
	items: PartUi[]
}

/** The current or next Part, and what it belongs to */
export interface ClockScreenPart {
	partInstance: PartUi | undefined
	segment: ClockScreenSegment | undefined
	showStyleBaseId: ShowStyleBaseId | undefined
	showStyleBase: UIShowStyleBase | undefined
	showStyleVariant: DBShowStyleVariant | undefined
}

export interface ClockScreenData {
	studio: UIStudio | undefined
	playlist: DBRundownPlaylist
	/** In playlist order */
	rundownIds: RundownId[]
	/** undefined when there is no current Part */
	current: ClockScreenPart | undefined
	/** undefined when there is no next Part */
	next: ClockScreenPart | undefined
}

/**
 * Subscribe to and load what the clock screens (Director, Presenter, Overlay) show about a playlist.
 * Returns undefined until the playlist has loaded.
 */
export function useClockScreenData({ studioId, playlistId }: ClockScreenProps): ClockScreenData | undefined {
	useClockScreenSubscriptions({ studioId, playlistId })

	const data = useTracker(() => getClockScreenData({ studioId, playlistId }), [studioId, playlistId])

	// When the playlist changes, the first render still has the data of the previous playlist
	return data?.playlist._id === playlistId ? data : undefined
}

function useClockScreenSubscriptions({ studioId, playlistId }: ClockScreenProps): void {
	useSubscription(MeteorPubSub.uiStudio, studioId)

	const playlist = useTracker(
		() =>
			RundownPlaylists.findOne(playlistId, {
				fields: {
					_id: 1,
					activationId: 1,
				},
			}) as Pick<DBRundownPlaylist, '_id' | 'activationId'> | undefined,
		[playlistId]
	)

	useSubscriptionIfEnabled(CorelibPubSub.rundownsInPlaylists, !!playlist, playlist ? [playlist._id] : [])

	const { rundownIds, showStyleBaseIds, showStyleVariantIds } = useRundownAndShowStyleIdsForPlaylist(playlist?._id)

	useSubscriptionIfEnabled(CorelibPubSub.segments, rundownIds.length > 0, rundownIds, {})
	useSubscriptionIfEnabled(CorelibPubSub.uiParts, !!playlist, playlist?._id ?? null)
	useSubscriptionIfEnabled(CorelibPubSub.uiPartInstances, !!playlist?.activationId, playlist?.activationId ?? null)
	useSubscriptionIfEnabled(CorelibPubSub.playlistTimingState, !!playlist, playlistId)
	useSubscriptions(
		MeteorPubSub.uiShowStyleBase,
		showStyleBaseIds.map((id) => [id])
	)
	useSubscriptionIfEnabled(CorelibPubSub.showStyleVariants, showStyleVariantIds.length > 0, null, showStyleVariantIds)

	const { currentPartInstance, nextPartInstance } = useTracker(
		() => {
			const playlist = RundownPlaylists.findOne(playlistId, {
				fields: {
					_id: 1,
					currentPartInfo: 1,
					nextPartInfo: 1,
					previousPartsInfo: 1,
				},
			}) as Pick<DBRundownPlaylist, '_id' | 'currentPartInfo' | 'nextPartInfo' | 'previousPartsInfo'> | undefined

			if (playlist) {
				return RundownPlaylistClientUtil.getSelectedPartInstances(playlist)
			} else {
				return { currentPartInstance: undefined, nextPartInstance: undefined, previousPartInstance: undefined }
			}
		},
		[playlistId],
		{ currentPartInstance: undefined, nextPartInstance: undefined, previousPartInstance: undefined }
	)

	const playlistActivationId = playlist?.activationId ?? null
	useSubscriptions(CorelibPubSub.uiPieceInstances, [
		currentPartInstance && [[currentPartInstance.rundownId], [currentPartInstance._id], playlistActivationId, {}],
		nextPartInstance && [[nextPartInstance.rundownId], [nextPartInstance._id], playlistActivationId, {}],
	])
}

function getClockScreenData({ studioId, playlistId }: ClockScreenProps): ClockScreenData | undefined {
	const studio = UIStudios.findOne(studioId)

	// Note: assignedAbSessions must not be excluded, the Director Screen shows them
	const playlist = RundownPlaylists.findOne(playlistId, {
		fields: {
			lastIncorrectPartPlaybackReported: 0,
			modified: 0,
			publicPlayoutPersistentState: 0,
			privatePlayoutPersistentState: 0,
			rundownRanksAreSetInSofie: 0,
			trackedAbSessions: 0,
			restoredFromSnapshotId: 0,
		},
	}) as DBRundownPlaylist | undefined
	if (!playlist) return undefined

	const rundowns = RundownPlaylistCollectionUtil.getRundownsOrdered(playlist)
	const rundownIds = rundowns.map((rundown) => rundown._id)

	const { currentPartInstance, nextPartInstance } = RundownPlaylistClientUtil.getSelectedPartInstances(playlist)
	if (!currentPartInstance && !nextPartInstance) {
		return { studio, playlist, rundownIds, current: undefined, next: undefined }
	}

	// This is to register a reactive dependency on Rundown-spanning PieceInstances, that we may miss otherwise.
	PieceInstances.find({
		rundownId: {
			$in: rundownIds,
		},
		dynamicallyInserted: {
			$exists: true,
		},
		'infinite.fromPreviousPart': false,
		'piece.lifespan': {
			$in: [PieceLifespan.OutOnRundownEnd, PieceLifespan.OutOnRundownChange, PieceLifespan.OutOnShowStyleEnd],
		},
		reset: {
			$ne: true,
		},
	}).fetch()

	const context: ResolvePartContext = {
		studio,
		playlist,
		orderedSegmentsAndParts: RundownPlaylistClientUtil.getSegmentsAndPartsSync(playlist),
		rundownsToShowStyles: new Map(rundowns.map((rundown) => [rundown._id, rundown.showStyleBaseId])),
		currentPartInstance,
		nextPartInstance,
	}

	return {
		studio,
		playlist,
		rundownIds,
		current: currentPartInstance && resolvePart(context, currentPartInstance),
		next: nextPartInstance && resolvePart(context, nextPartInstance),
	}
}

interface ResolvePartContext {
	studio: UIStudio | undefined
	playlist: DBRundownPlaylist
	orderedSegmentsAndParts: {
		segments: DBSegment[]
		parts: DBPart[]
	}
	rundownsToShowStyles: Map<RundownId, ShowStyleBaseId>
	currentPartInstance: PartInstance | undefined
	nextPartInstance: PartInstance | undefined
}

function resolvePart(context: ResolvePartContext, partInstance: PartInstance): ClockScreenPart {
	const { studio, playlist, orderedSegmentsAndParts, rundownsToShowStyles, currentPartInstance, nextPartInstance } =
		context

	const rundown = Rundowns.findOne(partInstance.rundownId, {
		fields: {
			_id: 1,
			showStyleBaseId: 1,
			showStyleVariantId: 1,
			name: 1,
			timing: 1,
		},
	})

	const result: ClockScreenPart = {
		partInstance: undefined,
		segment: undefined,
		showStyleBaseId: rundown?.showStyleBaseId,
		showStyleBase: undefined,
		showStyleVariant: undefined,
	}

	const segmentIndex = orderedSegmentsAndParts.segments.findIndex((s) => s._id === partInstance.segmentId)
	if (!rundown || segmentIndex < 0) return result

	result.showStyleBase = UIShowStyleBases.findOne(rundown.showStyleBaseId)
	result.showStyleVariant = ShowStyleVariants.findOne(rundown.showStyleVariantId)
	if (!result.showStyleBase) return result

	const rundownOrder = RundownPlaylistCollectionUtil.getRundownOrderedIDs(playlist)
	const rundownIndex = rundownOrder.indexOf(partInstance.rundownId)

	// This registers a reactive dependency on infinites-capping pieces, so that the segment can be
	// re-evaluated when a piece like that appears.
	const o = RundownUtils.getResolvedSegment(
		{
			showStyleBase: result.showStyleBase,
			studio,
			playlist,
			rundown,
			segment: orderedSegmentsAndParts.segments[segmentIndex],
			segmentsToReceiveOnRundownEndFromSet: new Set(
				orderedSegmentsAndParts.segments.map((s) => s._id).slice(0, segmentIndex)
			),
			rundownsToReceiveOnShowStyleEndFrom: rundownOrder.slice(0, rundownIndex),
			rundownsToShowStyles,
			orderedAllPartIds: orderedSegmentsAndParts.parts.map((part) => part._id),
			currentPartInstance,
			nextPartInstance,
		},
		{
			pieceInstanceSimulation: true,
			includeDisabledPieces: true,
		}
	)

	result.segment = { ...o.segmentExtended, items: o.parts }
	result.partInstance = o.parts.find((part) => part.instance._id === partInstance._id)

	return result
}
