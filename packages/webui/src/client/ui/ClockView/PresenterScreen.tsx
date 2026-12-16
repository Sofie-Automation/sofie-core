import ClassNames from 'classnames'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { useTiming } from '../RundownView/RundownTiming/withTiming.js'
import { useSubscriptionIfEnabled, useTracker } from '../../lib/ReactMeteorData/ReactMeteorData.js'
import { unprotectString } from '@sofie-automation/shared-lib/dist/lib/protectedString'
import { getCurrentTime } from '../../lib/systemTime.js'
import { MeteorPubSub } from '@sofie-automation/meteor-lib/dist/api/pubsub'
import { PieceIconContainer } from './ClockViewPieceIcons/ClockViewPieceIcon.js'
import { PieceNameContainer } from './ClockViewPieceIcons/ClockViewPieceName.js'
import { Timediff } from './Timediff.js'
import { CountdownType } from '@sofie-automation/blueprints-integration'
import { PieceFreezeContainer } from './ClockViewPieceIcons/ClockViewFreezeCount.js'
import { AdjustLabelFit, type AdjustLabelFitProps } from '../util/AdjustLabelFit.js'
import { PlaylistTiming } from '@sofie-automation/corelib/dist/playout/rundownTiming'
import type { DashboardLayout, RundownLayoutBase } from '@sofie-automation/meteor-lib/dist/collections/RundownLayouts'
import type { RundownId, RundownPlaylistId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { DBShowStyleVariant } from '@sofie-automation/corelib/dist/dataModel/ShowStyleVariant'
import { RundownLayoutsAPI } from '../../lib/rundownLayouts.js'
import { ShelfDashboardLayout } from '../Shelf/ShelfDashboardLayout.js'
import queryString from 'query-string'
import { calculatePartInstanceExpectedDurationWithTransition } from '@sofie-automation/corelib/dist/playout/timings'
import { RundownLayouts, Rundowns } from '../../collections/index.js'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import { useSetDocumentClass, useSetDocumentDarkTheme } from '../util/useSetDocumentClass.js'
import { useRundownAndShowStyleIdsForPlaylist } from '../util/useRundownAndShowStyleIdsForPlaylist.js'
import { CurrentPartOrSegmentRemaining } from '../RundownView/RundownHeader/CurrentPartOrSegmentRemaining.js'
import { RundownStatusBar } from './RundownStatusBar.js'
import { type ClockScreenData, type ClockScreenProps, useClockScreenData } from './useClockScreenData.js'
import type { UIShowStyleBase } from '@sofie-automation/corelib/src/dataModel/ShowStyleBase.js'
import type { UIStudio } from '@sofie-automation/corelib/src/dataModel/Studio.js'
import { OverUnderChip } from '../../lib/Components/OverUnderChip.js'

/**
 * This component renders a Countdown screen for a given playlist
 */
export function PresenterScreen({ playlistId, studioId }: Readonly<ClockScreenProps>): JSX.Element | null {
	const data = useClockScreenData({ playlistId, studioId })
	const presenterLayout = usePresenterLayout(playlistId, data?.rundownIds[0])

	useSetDocumentClass('dark', 'xdark')
	useSetDocumentDarkTheme()

	if (!data) return null

	if (presenterLayout && RundownLayoutsAPI.isDashboardLayout(presenterLayout)) {
		return (
			<PresenterScreenContentDashboardLayout
				studio={data.studio}
				playlist={data.playlist}
				currentShowStyleBase={data.current?.showStyleBase}
				currentShowStyleVariant={data.current?.showStyleVariant}
				layout={presenterLayout}
			/>
		)
	} else {
		return <PresenterScreenContentDefaultLayout {...data} />
	}
}

/**
 * Find the layout to use: the one chosen in the URL by id or by part of its name, or else the first Presenter layout
 * @param firstRundownId The Rundown to use the ShowStyle of
 */
function usePresenterLayout(
	playlistId: RundownPlaylistId,
	firstRundownId: RundownId | undefined
): RundownLayoutBase | undefined {
	const { rundownIds, showStyleBaseIds } = useRundownAndShowStyleIdsForPlaylist(playlistId)

	useSubscriptionIfEnabled(MeteorPubSub.rundownLayouts, showStyleBaseIds.length > 0, showStyleBaseIds)
	// Used by the panels in dashboard layouts
	useSubscriptionIfEnabled(CorelibPubSub.uiPieces, rundownIds.length > 0, rundownIds, null)

	return useTracker(() => {
		const rundown = firstRundownId && Rundowns.findOne(firstRundownId, { fields: { showStyleBaseId: 1 } })
		if (!rundown) return undefined

		const rundownLayouts = RundownLayouts.find({ showStyleBaseId: rundown.showStyleBaseId }).fetch()

		const selectedLayout = queryString.parse(location.search)['presenterLayout'] as string | undefined
		const layout =
			(selectedLayout &&
				(rundownLayouts.find((i) => unprotectString(i._id) === selectedLayout) ||
					rundownLayouts.find((i) => i.name.indexOf(selectedLayout) >= 0))) ||
			rundownLayouts.find((i) => RundownLayoutsAPI.isLayoutForPresenterView(i))

		return layout && RundownLayoutsAPI.isLayoutForPresenterView(layout) ? layout : undefined
	}, [firstRundownId])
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

function PresenterScreenContentDefaultLayout({ playlist, rundownIds, current, next }: Readonly<ClockScreenData>) {
	const timingDurations = useTiming()

	const currentPartInstance = current?.partInstance
	const currentSegment = current?.segment
	const currentShowStyleBaseId = current?.showStyleBaseId
	const nextPartInstance = next?.partInstance
	const nextSegment = next?.segment
	const nextShowStyleBaseId = next?.showStyleBaseId

	const currentPartOrSegmentCountdown =
		timingDurations.remainingBudgetOnCurrentSegment ?? timingDurations.remainingTimeOnCurrentPart ?? 0

	const expectedStart = PlaylistTiming.getExpectedStart(playlist.timing)

	return (
		<div className="presenter-screen">
			<div className="presenter-screen__part presenter-screen__part--current-part">
				<div
					className={ClassNames('presenter-screen__segment-name', {
						live: currentSegment !== undefined,
					})}
				>
					{currentSegment ? <AdjustLabelFit {...SEGMENT_NAME_FIT} label={currentSegment.name} /> : null}
					<div className="presenter-screen__segment-name__timer">
						<div className="presenter-screen__segment-name__timer-inner">
							<OverUnderChip className="screen-timing-clock over-under-chip--overlay" rundownPlaylist={playlist} />
						</div>
					</div>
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
								<PieceFreezeContainer
									partInstanceId={currentPartInstance.instance._id}
									showStyleBaseId={currentShowStyleBaseId}
									rundownIds={rundownIds}
									partAutoNext={currentPartInstance.instance.part.autoNext || false}
									partExpectedDuration={calculatePartInstanceExpectedDurationWithTransition(
										currentPartInstance.instance
									)}
									partStartedPlayback={currentPartInstance.instance.timings?.plannedStartedPlayback}
									playlistActivationId={playlist?.activationId}
								/>
							)}
						</div>
						<div className="presenter-screen__part__part-countdown">
							<Timediff time={currentPartOrSegmentCountdown} />
						</div>
					</>
				) : expectedStart ? (
					<div className="presenter-screen__rundown-countdown">
						<Timediff time={expectedStart - getCurrentTime()} />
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
