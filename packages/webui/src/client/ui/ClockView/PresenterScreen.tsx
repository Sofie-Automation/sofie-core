import ClassNames from 'classnames'
import type { DBSegment } from '@sofie-automation/corelib/dist/dataModel/Segment'
import type { PartUi } from '../SegmentTimeline/SegmentTimelineContainer.js'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import type { Rundown } from '@sofie-automation/corelib/dist/dataModel/Rundown'
import { TimerValueMode, usePlaylistTimingValue } from '../RundownView/RundownTiming/usePlaylistTimingValue.js'
import {
	useSubscription,
	useSubscriptions,
	useSubscriptionIfEnabled,
	useTracker,
} from '../../lib/ReactMeteorData/ReactMeteorData.js'
import { protectString, unprotectString } from '@sofie-automation/shared-lib/dist/lib/protectedString'
import { MeteorPubSub } from '@sofie-automation/meteor-lib/dist/api/pubsub'
import { PieceIconContainer } from './ClockViewPieceIcons/ClockViewPieceIcon.js'
import { PieceNameContainer } from './ClockViewPieceIcons/ClockViewPieceName.js'
import { Timediff } from './Timediff.js'
import { RundownUtils } from '../../lib/rundown.js'
import { CountdownType, PieceLifespan } from '@sofie-automation/blueprints-integration'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import { PieceFreezeContainer } from './ClockViewPieceIcons/ClockViewFreezeCount.js'
import { AdjustLabelFit, type AdjustLabelFitProps } from '../util/AdjustLabelFit.js'
import type { DashboardLayout, RundownLayoutBase } from '@sofie-automation/meteor-lib/dist/collections/RundownLayouts'
import type {
	RundownId,
	RundownLayoutId,
	RundownPlaylistId,
	ShowStyleBaseId,
	ShowStyleVariantId,
	StudioId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { DBShowStyleVariant } from '@sofie-automation/corelib/dist/dataModel/ShowStyleVariant'
import { RundownLayoutsAPI } from '../../lib/rundownLayouts.js'
import { ShelfDashboardLayout } from '../Shelf/ShelfDashboardLayout.js'
import queryString from 'query-string'
import { UIShowStyleBases, UIStudios } from '../Collections.js'
import {
	PieceInstances,
	RundownLayouts,
	RundownPlaylists,
	Rundowns,
	ShowStyleVariants,
} from '../../collections/index.js'
import { RundownPlaylistCollectionUtil } from '../../collections/rundownPlaylistUtil.js'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import { useSetDocumentClass, useSetDocumentDarkTheme } from '../util/useSetDocumentClass.js'
import { useRundownAndShowStyleIdsForPlaylist } from '../util/useRundownAndShowStyleIdsForPlaylist.js'
import { RundownPlaylistClientUtil } from '../../lib/rundownPlaylistUtil.js'
import { CurrentPartOrSegmentRemaining } from '../RundownView/RundownHeader/CurrentPartOrSegmentRemaining.js'
import { RundownStatusBar } from './RundownStatusBar.js'
import type { UIShowStyleBase } from '@sofie-automation/corelib/src/dataModel/ShowStyleBase.js'
import type { UIStudio } from '@sofie-automation/corelib/src/dataModel/Studio.js'
import type { PartInstance } from '@sofie-automation/corelib/src/dataModel/PartInstance.js'
import { OverUnderChip } from '../../lib/Components/OverUnderChip.js'

// TODO: We have another definition of this in the Director screen, and there is also another SegmentUI type. We should look into clearing this up.
interface SegmentUi extends DBSegment {
	items: Array<PartUi>
}

interface TimeMap {
	[key: string]: number
}

interface PresenterScreenProps {
	studioId: StudioId
	playlistId: RundownPlaylistId
	segmentLiveDurations?: TimeMap
}
export interface PresenterScreenTrackedProps {
	studio: UIStudio | undefined
	playlist: DBRundownPlaylist | undefined
	rundowns: Rundown[]
	segments: Array<SegmentUi>
	currentSegment: SegmentUi | undefined
	currentPartInstance: PartUi | undefined
	nextSegment: SegmentUi | undefined
	nextPartInstance: PartUi | undefined
	currentShowStyleBaseId: ShowStyleBaseId | undefined
	currentShowStyleBase: UIShowStyleBase | undefined
	currentShowStyleVariantId: ShowStyleVariantId | undefined
	currentShowStyleVariant: DBShowStyleVariant | undefined
	nextShowStyleBaseId: ShowStyleBaseId | undefined
	showStyleBaseIds: ShowStyleBaseId[]
	rundownIds: RundownId[]
	rundownLayouts?: Array<RundownLayoutBase>
	presenterLayoutId: RundownLayoutId | undefined
	margin: number | undefined
	fontSize: number | undefined
}

function getShowStyleBaseIdSegmentPartUi(
	partInstance: PartInstance,
	playlist: DBRundownPlaylist,
	orderedSegmentsAndParts: {
		segments: DBSegment[]
		parts: DBPart[]
	},
	rundownsToShowStyles: Map<RundownId, ShowStyleBaseId>,
	currentPartInstance: PartInstance | undefined,
	nextPartInstance: PartInstance | undefined,
	studio: UIStudio | undefined
): {
	showStyleBaseId: ShowStyleBaseId | undefined
	showStyleBase: UIShowStyleBase | undefined
	showStyleVariantId: ShowStyleVariantId | undefined
	showStyleVariant: DBShowStyleVariant | undefined
	segment: SegmentUi | undefined
	partInstance: PartUi | undefined
} {
	let showStyleBaseId: ShowStyleBaseId | undefined = undefined
	let showStyleBase: UIShowStyleBase | undefined = undefined
	let showStyleVariantId: ShowStyleVariantId | undefined = undefined
	let showStyleVariant: DBShowStyleVariant | undefined = undefined
	let segment: SegmentUi | undefined = undefined
	let partInstanceUi: PartUi | undefined = undefined

	const currentRundown = Rundowns.findOne(partInstance.rundownId, {
		fields: {
			_id: 1,
			showStyleBaseId: 1,
			showStyleVariantId: 1,
			name: 1,
			timing: 1,
		},
	})
	showStyleBaseId = currentRundown?.showStyleBaseId
	showStyleVariantId = currentRundown?.showStyleVariantId

	const segmentIndex = orderedSegmentsAndParts.segments.findIndex((s) => s._id === partInstance.segmentId)
	if (currentRundown && segmentIndex >= 0) {
		const rundownOrder = RundownPlaylistCollectionUtil.getRundownOrderedIDs(playlist)
		const rundownIndex = rundownOrder.indexOf(partInstance.rundownId)
		showStyleBase = UIShowStyleBases.findOne(showStyleBaseId)
		showStyleVariant = ShowStyleVariants.findOne(showStyleVariantId)

		if (showStyleBase) {
			// This registers a reactive dependency on infinites-capping pieces, so that the segment can be
			// re-evaluated when a piece like that appears.

			const o = RundownUtils.getResolvedSegment(
				{
					showStyleBase,
					studio,
					playlist,
					rundown: currentRundown,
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

			segment = {
				...o.segmentExtended,
				items: o.parts,
			}

			partInstanceUi = o.parts.find((part) => part.instance._id === partInstance._id)
		}
	}

	return {
		showStyleBaseId: showStyleBaseId,
		showStyleBase,
		showStyleVariantId,
		showStyleVariant,
		segment: segment,
		partInstance: partInstanceUi,
	}
}

export const getPresenterScreenReactive = (
	studioId: StudioId,
	playlistId: RundownPlaylistId
): PresenterScreenTrackedProps => {
	const studio = UIStudios.findOne(studioId)

	let playlist: DBRundownPlaylist | undefined

	if (playlistId)
		playlist = RundownPlaylists.findOne(playlistId, {
			fields: {
				lastIncorrectPartPlaybackReported: 0,
				modified: 0,
				publicPlayoutPersistentState: 0,
				privatePlayoutPersistentState: 0,
				rundownRanksAreSetInSofie: 0,
				trackedAbSessions: 0,
				restoredFromSnapshotId: 0,
			},
		})
	const segments: Array<SegmentUi> = []
	let showStyleBaseIds: ShowStyleBaseId[] = []
	let rundowns: Rundown[] = []
	let rundownIds: RundownId[] = []

	let currentSegment: SegmentUi | undefined = undefined
	let currentPartInstanceUi: PartUi | undefined = undefined
	let currentShowStyleBaseId: ShowStyleBaseId | undefined = undefined
	let currentShowStyleBase: UIShowStyleBase | undefined = undefined
	let currentShowStyleVariantId: ShowStyleVariantId | undefined = undefined
	let currentShowStyleVariant: DBShowStyleVariant | undefined = undefined

	let nextSegment: SegmentUi | undefined = undefined
	let nextPartInstanceUi: PartUi | undefined = undefined
	let nextShowStyleBaseId: ShowStyleBaseId | undefined = undefined

	const params = queryString.parse(location.search)
	const presenterLayoutId = protectString<RundownLayoutId>((params['presenterLayout'] as string) || '')
	const margin = (() => {
		// Support both `margin` (PrompterView) and `margins` / `m` (legacy/typos in URLs)
		const raw = (params['margin'] ?? params['margins'] ?? params['m']) as string
		const val = Number.parseInt(raw, 10)
		return Number.isNaN(val) ? undefined : val
	})()
	const fontSize = (() => {
		// Support both `fontsize` (PrompterView) and `fontSize` (camelCase URLs)
		const raw = (params['fontsize'] ?? params['fontSize']) as string
		const val = Number.parseInt(raw, 10)
		return Number.isNaN(val) ? undefined : val
	})()

	if (playlist) {
		rundowns = RundownPlaylistCollectionUtil.getRundownsOrdered(playlist)
		const orderedSegmentsAndParts = RundownPlaylistClientUtil.getSegmentsAndPartsSync(playlist)
		rundownIds = rundowns.map((rundown) => rundown._id)
		const rundownsToShowstyles: Map<RundownId, ShowStyleBaseId> = new Map()
		for (const rundown of rundowns) {
			rundownsToShowstyles.set(rundown._id, rundown.showStyleBaseId)
		}
		showStyleBaseIds = rundowns.map((rundown) => rundown.showStyleBaseId)
		const { currentPartInstance, nextPartInstance } = RundownPlaylistClientUtil.getSelectedPartInstances(playlist)
		const partInstance = currentPartInstance ?? nextPartInstance
		if (partInstance) {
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

			if (currentPartInstance) {
				const current = getShowStyleBaseIdSegmentPartUi(
					currentPartInstance,
					playlist,
					orderedSegmentsAndParts,
					rundownsToShowstyles,
					currentPartInstance,
					nextPartInstance,
					studio
				)
				currentSegment = current.segment
				currentPartInstanceUi = current.partInstance
				currentShowStyleBaseId = current.showStyleBaseId
				currentShowStyleBase = current.showStyleBase
				currentShowStyleVariantId = current.showStyleVariantId
				currentShowStyleVariant = current.showStyleVariant
			}

			if (nextPartInstance) {
				const next = getShowStyleBaseIdSegmentPartUi(
					nextPartInstance,
					playlist,
					orderedSegmentsAndParts,
					rundownsToShowstyles,
					currentPartInstance,
					nextPartInstance,
					studio
				)
				nextSegment = next.segment
				nextPartInstanceUi = next.partInstance
				nextShowStyleBaseId = next.showStyleBaseId
			}
		}
	}
	return {
		studio,
		segments,
		playlist,
		rundowns,
		showStyleBaseIds,
		rundownIds,
		currentSegment,
		currentPartInstance: currentPartInstanceUi,
		currentShowStyleBaseId,
		currentShowStyleBase,
		currentShowStyleVariantId,
		currentShowStyleVariant,
		nextSegment,
		nextPartInstance: nextPartInstanceUi,
		nextShowStyleBaseId,
		rundownLayouts:
			rundowns.length > 0 ? RundownLayouts.find({ showStyleBaseId: rundowns[0].showStyleBaseId }).fetch() : undefined,
		presenterLayoutId,
		margin,
		fontSize,
	}
}

/**
 * This component renders a Countdown screen for a given playlist
 */
export function PresenterScreen({ playlistId, studioId }: PresenterScreenProps): JSX.Element {
	usePresenterScreenSubscriptions({ playlistId, studioId })

	const presenterScreenProps = useTracker(
		() => getPresenterScreenReactive(studioId, playlistId),
		[studioId, playlistId]
	)

	let selectedPresenterLayout: RundownLayoutBase | undefined = undefined

	if (presenterScreenProps?.rundownLayouts) {
		// first try to use the one selected by the user
		if (presenterScreenProps.presenterLayoutId) {
			selectedPresenterLayout = presenterScreenProps.rundownLayouts.find(
				(i) => i._id === presenterScreenProps.presenterLayoutId
			)
		}

		// if couldn't find based on id, try matching part of the name
		if (presenterScreenProps.presenterLayoutId && !selectedPresenterLayout) {
			selectedPresenterLayout = presenterScreenProps.rundownLayouts.find(
				(i) => i.name.indexOf(unprotectString(presenterScreenProps.presenterLayoutId!)) >= 0
			)
		}

		// if still not found, use the first one
		if (!selectedPresenterLayout) {
			selectedPresenterLayout = presenterScreenProps.rundownLayouts.find((i) =>
				RundownLayoutsAPI.isLayoutForPresenterView(i)
			)
		}
	}

	const presenterLayout =
		selectedPresenterLayout && RundownLayoutsAPI.isLayoutForPresenterView(selectedPresenterLayout)
			? selectedPresenterLayout
			: undefined

	useSetDocumentClass('dark', 'xdark')
	useSetDocumentDarkTheme()

	if (presenterLayout && RundownLayoutsAPI.isDashboardLayout(presenterLayout)) {
		return (
			<PresenterScreenContentDashboardLayout
				studio={presenterScreenProps?.studio}
				playlist={presenterScreenProps?.playlist}
				currentShowStyleBase={presenterScreenProps?.currentShowStyleBase}
				currentShowStyleVariant={presenterScreenProps?.currentShowStyleVariant}
				layout={presenterLayout}
			/>
		)
	} else {
		return (
			<PresenterScreenContentDefaultLayout
				playlist={presenterScreenProps?.playlist}
				currentPartInstance={presenterScreenProps?.currentPartInstance}
				nextPartInstance={presenterScreenProps?.nextPartInstance}
				currentSegment={presenterScreenProps?.currentSegment}
				currentShowStyleBaseId={presenterScreenProps?.currentShowStyleBaseId}
				currentShowStyleBase={presenterScreenProps?.currentShowStyleBase}
				currentShowStyleVariantId={presenterScreenProps?.currentShowStyleVariantId}
				currentShowStyleVariant={presenterScreenProps?.currentShowStyleVariant}
				nextSegment={presenterScreenProps?.nextSegment}
				nextShowStyleBaseId={presenterScreenProps?.nextShowStyleBaseId}
				playlistId={playlistId}
				presenterLayoutId={presenterScreenProps?.presenterLayoutId}
				rundownIds={presenterScreenProps?.rundownIds ?? []}
				rundowns={presenterScreenProps?.rundowns ?? []}
				segments={presenterScreenProps?.segments ?? []}
				showStyleBaseIds={presenterScreenProps?.showStyleBaseIds ?? []}
				margin={presenterScreenProps?.margin}
				fontSize={presenterScreenProps?.fontSize}
				studio={presenterScreenProps?.studio}
				studioId={studioId}
			/>
		)
	}
}

export function usePresenterScreenSubscriptions(props: PresenterScreenProps): void {
	useSubscription(MeteorPubSub.uiStudio, props.studioId)

	const playlist = useTracker(
		() =>
			RundownPlaylists.findOne(props.playlistId, {
				fields: {
					_id: 1,
					activationId: 1,
				},
			}) as Pick<DBRundownPlaylist, '_id' | 'activationId'> | undefined,
		[props.playlistId]
	)

	useSubscriptionIfEnabled(CorelibPubSub.rundownsInPlaylists, !!playlist, playlist ? [playlist._id] : [])

	const { rundownIds, showStyleBaseIds, showStyleVariantIds } = useRundownAndShowStyleIdsForPlaylist(playlist?._id)

	useSubscriptionIfEnabled(CorelibPubSub.segments, rundownIds.length > 0, rundownIds, {})
	useSubscriptionIfEnabled(CorelibPubSub.uiParts, !!playlist, playlist?._id ?? null)
	useSubscriptionIfEnabled(CorelibPubSub.uiPartInstances, !!playlist?.activationId, playlist?.activationId ?? null)
	useSubscriptionIfEnabled(CorelibPubSub.playlistTimingState, !!playlist, props.playlistId)
	useSubscriptionIfEnabled(CorelibPubSub.uiPieces, rundownIds.length > 0, rundownIds, null)
	useSubscriptions(
		MeteorPubSub.uiShowStyleBase,
		showStyleBaseIds.map((id) => [id])
	)
	useSubscriptionIfEnabled(CorelibPubSub.showStyleVariants, showStyleVariantIds.length > 0, null, showStyleVariantIds)
	useSubscriptionIfEnabled(MeteorPubSub.rundownLayouts, showStyleBaseIds.length > 0, showStyleBaseIds)

	const { currentPartInstance, nextPartInstance } = useTracker(
		() => {
			const playlist = RundownPlaylists.findOne(props.playlistId, {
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
		[props.playlistId],
		{ currentPartInstance: undefined, nextPartInstance: undefined, previousPartInstance: undefined }
	)

	const playlistActivationId = playlist?.activationId ?? null
	useSubscriptions(CorelibPubSub.uiPieceInstances, [
		currentPartInstance && [[currentPartInstance.rundownId], [currentPartInstance._id], playlistActivationId, {}],
		nextPartInstance && [[nextPartInstance.rundownId], [nextPartInstance._id], playlistActivationId, {}],
	])
}

interface PresenterScreenContentDashboardLayoutProps {
	studio: UIStudio | undefined
	playlist: DBRundownPlaylist | undefined
	currentShowStyleBase: UIShowStyleBase | undefined
	currentShowStyleVariant: DBShowStyleVariant | undefined

	layout: DashboardLayout
}
function PresenterScreenContentDashboardLayout({
	studio,
	playlist,
	currentShowStyleBase,
	currentShowStyleVariant,
	layout,
}: Readonly<PresenterScreenContentDashboardLayoutProps>) {
	if (studio && playlist && currentShowStyleBase && currentShowStyleVariant) {
		return (
			<div className="presenter-screen">
				<ShelfDashboardLayout
					rundownLayout={layout}
					playlist={playlist}
					showStyleBase={currentShowStyleBase}
					showStyleVariant={currentShowStyleVariant}
					studio={studio}
					studioMode={false}
					shouldQueue={false}
					selectedPiece={undefined}
				/>
			</div>
		)
	}
	return null
}

const SEGMENT_NAME_FIT: Partial<AdjustLabelFitProps> = {
	minFontWidth: 70,
	hardCutText: true,
}
const PIECE_NAME_FIT: AdjustLabelFitProps = {
	label: '', // replaced with the name of the piece
	width: '100%',
	fontWeight: 450,
	minFontWidth: 55,
	hardCutText: true,
}

export function PresenterScreenContentDefaultLayout({
	playlist,
	segments,
	currentShowStyleBaseId,
	nextShowStyleBaseId,
	playlistId,
	currentPartInstance,
	currentSegment,

	nextPartInstance,
	nextSegment,
	rundownIds,
}: Readonly<PresenterScreenProps & PresenterScreenTrackedProps>): JSX.Element | null {
	// Only the countdown of the part shown here, as on the Director screen: for a moment after a
	// take the published state can still describe the previous part, and the hook then returns what
	// the server publishes for the part just taken instead
	const forThisPart = { forPartInstanceId: currentPartInstance?.instance._id ?? null }
	// The segment budget takes precedence when the on-air segment has one
	const remainingBudget = usePlaylistTimingValue(
		playlistId,
		'remainingBudgetOnCurrentSegment',
		TimerValueMode.Duration,
		forThisPart
	)
	const remainingOnPart = usePlaylistTimingValue(
		playlistId,
		'remainingOnCurrentPart',
		TimerValueMode.Duration,
		forThisPart
	)
	const expectedStart = usePlaylistTimingValue(playlistId, 'plannedStart', TimerValueMode.Timestamp)
	// the time until the planned start, drawn again at the moment its own second changes
	const untilPlannedStart = usePlaylistTimingValue(playlistId, 'plannedStart', TimerValueMode.Duration)

	if (playlist && playlistId && segments) {
		const currentPartOrSegmentCountdown = remainingBudget ?? remainingOnPart

		return (
			<div className="presenter-screen">
				<div className="presenter-screen__part presenter-screen__part--current-part">
					<OverUnderChip className="screen-timing-clock over-under-chip--overlay" rundownPlaylist={playlist} />
					<div
						className={ClassNames('presenter-screen__segment-name', {
							live: currentSegment !== undefined,
						})}
					>
						{currentSegment ? <AdjustLabelFit {...SEGMENT_NAME_FIT} label={currentSegment.name} /> : null}
					</div>
					{currentPartInstance && currentShowStyleBaseId ? (
						<>
							<div className="presenter-screen__part__piece-icon">
								<PieceIconContainer
									partInstanceId={currentPartInstance.instance._id}
									showStyleBaseId={currentShowStyleBaseId}
									rundownIds={rundownIds}
									playlistActivationId={playlist?.activationId}
								/>
							</div>
							<div className="presenter-screen__part__piece-name">
								<PieceNameContainer
									partName={currentPartInstance.instance.part.title}
									partInstanceId={currentPartInstance.instance._id}
									showStyleBaseId={currentShowStyleBaseId}
									rundownIds={rundownIds}
									playlistActivationId={playlist?.activationId}
									autowidth={PIECE_NAME_FIT}
								/>
							</div>
							<div className="presenter-screen__part__piece-countdown">
								{currentSegment?.segmentTiming?.countdownType === CountdownType.SEGMENT_BUDGET_DURATION ? (
									<CurrentPartOrSegmentRemaining
										currentPartInstanceId={currentPartInstance.instance._id}
										heavyClassName="overtime"
									/>
								) : (
									<PieceFreezeContainer playlistId={playlistId} partInstanceId={currentPartInstance.instance._id} />
								)}
							</div>
							<div className="presenter-screen__part__part-countdown">
								{/* empty rather than 00:00 while there is no countdown for this part */}
								{currentPartOrSegmentCountdown !== null && <Timediff time={currentPartOrSegmentCountdown} />}
							</div>
						</>
					) : expectedStart && untilPlannedStart !== null ? (
						<div className="presenter-screen__rundown-countdown">
							<Timediff time={untilPlannedStart} />
						</div>
					) : null}
				</div>
				<div className="presenter-screen__part presenter-screen__part--next-part">
					<div
						className={ClassNames('presenter-screen__segment-name', {
							next: nextSegment !== undefined && nextSegment?._id !== currentSegment?._id,
						})}
					>
						{nextSegment && nextSegment._id !== currentSegment?._id ? (
							<AdjustLabelFit {...SEGMENT_NAME_FIT} label={nextSegment.name} />
						) : null}
					</div>
					{nextPartInstance && nextShowStyleBaseId ? (
						<>
							<div className="presenter-screen__part__piece-icon">
								<PieceIconContainer
									partInstanceId={nextPartInstance.instance._id}
									showStyleBaseId={nextShowStyleBaseId}
									rundownIds={rundownIds}
									playlistActivationId={playlist?.activationId}
								/>
							</div>
							<div className="presenter-screen__part__piece-name">
								{currentPartInstance && currentPartInstance.instance.part.autoNext ? (
									<img
										className="presenter-screen__part__auto-next-icon"
										src="/icons/auto-presenter-screen.svg"
										alt="Autonext"
									/>
								) : null}
								{nextPartInstance && nextShowStyleBaseId && nextPartInstance.instance.part.title ? (
									<PieceNameContainer
										partName={nextPartInstance.instance.part.title}
										partInstanceId={nextPartInstance.instance._id}
										showStyleBaseId={nextShowStyleBaseId}
										rundownIds={rundownIds}
										playlistActivationId={playlist?.activationId}
										autowidth={PIECE_NAME_FIT}
									/>
								) : (
									'_'
								)}
							</div>
						</>
					) : null}
				</div>
				<RundownStatusBar playlist={playlist} />
			</div>
		)
	}
	return null
}
