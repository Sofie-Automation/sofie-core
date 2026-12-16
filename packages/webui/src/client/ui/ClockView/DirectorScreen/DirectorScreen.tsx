import ClassNames from 'classnames'
import type { ABSessionAssignment } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { useTracker } from '../../../lib/ReactMeteorData/ReactMeteorData.js'
import { getCurrentTime } from '../../../lib/systemTime.js'
import { PieceIconContainer } from '../ClockViewPieceIcons/ClockViewPieceIcon.js'
import { PieceNameContainer } from '../ClockViewPieceIcons/ClockViewPieceName.js'
import { Timediff } from '../Timediff.js'
import { SourceLayerType } from '@sofie-automation/blueprints-integration'
import { PieceFreezeContainer } from '../ClockViewPieceIcons/ClockViewFreezeCount.js'
import { PlaylistTiming } from '@sofie-automation/corelib/dist/playout/rundownTiming'
import { calculatePartInstanceExpectedDurationWithTransition } from '@sofie-automation/corelib/dist/playout/timings'
import { UIShowStyleBases } from '../../Collections.js'
import { PieceInstances } from '../../../collections/index.js'
import { useSetDocumentClass } from '../../util/useSetDocumentClass.js'
import { CurrentPartOrSegmentRemaining } from '../../RundownView/RundownHeader/CurrentPartOrSegmentRemaining.js'

import { AdjustLabelFit } from '../../util/AdjustLabelFit.js'
import { AutoNextStatus } from '../../RundownView/RundownTiming/AutoNextStatus.js'
import { useTranslation } from 'react-i18next'
import type { DBShowStyleBase, UIShowStyleBase } from '@sofie-automation/corelib/dist/dataModel/ShowStyleBase'
import type { PieceInstance } from '@sofie-automation/corelib/dist/dataModel/PieceInstance.js'
import { DirectorScreenTop } from './DirectorScreenTop.js'
import { useTiming } from '../../RundownView/RundownTiming/withTiming.js'
import { RundownStatusBar } from '../RundownStatusBar.js'
import { type ClockScreenProps, useClockScreenData } from '../useClockScreenData.js'

/**
 * Determines whether a piece instance should display its AB resolver channel assignment on the Director screen.
 * Checks piece-level override first, then falls back to show style configuration.
 * Note: Future screens (presenter, camera) will have their own showOn* flags when implemented.
 */
function shouldDisplayAbChannel(
	pieceInstance: PieceInstance,
	showStyleBase: UIShowStyleBase,
	config?: DBShowStyleBase['abChannelDisplay']
): boolean {
	// Check piece-level override first (from blueprint)
	const piece = pieceInstance.piece as any
	if (piece.displayAbChannel !== undefined) {
		return piece.displayAbChannel
	}

	// If no config, use sensible defaults but don't show (screen flag defaults to false)
	const effectiveConfig: NonNullable<DBShowStyleBase['abChannelDisplay']> = config ?? {
		// Default: guess VT and LIVE_SPEAK types
		sourceLayerIds: [],
		sourceLayerTypes: [SourceLayerType.VT, SourceLayerType.LIVE_SPEAK],
		outputLayerIds: [],

		// But don't show by default
		showOnDirectorScreen: false,
	}

	// Check if display is enabled for director screen
	if (!effectiveConfig.showOnDirectorScreen) return false

	const sourceLayer = showStyleBase.sourceLayers?.[pieceInstance.piece.sourceLayerId]

	// Check if output layer filter is specified and doesn't match
	if (effectiveConfig.outputLayerIds.length > 0) {
		if (!effectiveConfig.outputLayerIds.includes(pieceInstance.piece.outputLayerId)) {
			return false
		}
	}

	// Check source layer filters (ID or Type)
	// If both filters are empty, show all pieces (no filtering)
	const hasSourceLayerIdFilter = effectiveConfig.sourceLayerIds.length > 0
	const hasSourceLayerTypeFilter = effectiveConfig.sourceLayerTypes.length > 0

	if (!hasSourceLayerIdFilter && !hasSourceLayerTypeFilter) {
		return true
	}

	// Check if source layer ID is explicitly listed
	if (hasSourceLayerIdFilter && effectiveConfig.sourceLayerIds.includes(pieceInstance.piece.sourceLayerId)) {
		return true
	}

	// Check sourceLayer type match
	if (hasSourceLayerTypeFilter && sourceLayer?.type && effectiveConfig.sourceLayerTypes.includes(sourceLayer.type)) {
		return true
	}

	return false
}

/**
 * This component renders the Director screen for a given playlist
 */
export function DirectorScreen({ playlistId, studioId }: Readonly<ClockScreenProps>): JSX.Element | null {
	const data = useClockScreenData({ playlistId, studioId })

	const playlist = data?.playlist
	const rundownIds = data?.rundownIds ?? []
	const currentPartInstance = data?.current?.partInstance
	const currentSegment = data?.current?.segment
	const currentShowStyleBaseId = data?.current?.showStyleBaseId
	const currentShowStyleBase = data?.current?.showStyleBase
	const nextPartInstance = data?.next?.partInstance
	const nextSegment = data?.next?.segment
	const nextShowStyleBaseId = data?.next?.showStyleBaseId

	useSetDocumentClass('dark', 'xdark')
	const { t } = useTranslation()

	useTiming()

	// Compute current and next clip player ids (for pieces with AB sessions)
	const currentClipPlayer: string | undefined = useTracker(() => {
		if (!currentPartInstance || !currentShowStyleBase || !playlist?.assignedAbSessions) return undefined
		const config = currentShowStyleBase.abChannelDisplay
		const instances = PieceInstances.find({
			partInstanceId: currentPartInstance.instance._id,
			reset: { $ne: true },
		}).fetch()
		for (const pi of instances) {
			// Use configuration to determine if this piece should display AB channel
			if (!shouldDisplayAbChannel(pi, currentShowStyleBase, config)) continue
			const ab = pi.piece.abSessions
			if (!ab || ab.length === 0) continue
			for (const s of ab) {
				const pool = playlist.assignedAbSessions?.[s.poolName]
				if (!pool) continue
				const matches: ABSessionAssignment[] = []
				for (const key in pool) {
					const a = pool[key]
					if (a && a.sessionName === s.sessionName) matches.push(a)
				}
				const live = matches.find((m) => !m.lookahead)
				const la = matches.find((m) => m.lookahead)
				if (live) return String(live.playerId)
				if (la) return String(la.playerId)
			}
		}
		return undefined
	}, [currentPartInstance?.instance._id, currentShowStyleBase?._id, playlist?.assignedAbSessions])

	const nextClipPlayer: string | undefined = useTracker(() => {
		if (!nextPartInstance || !nextShowStyleBaseId || !playlist?.assignedAbSessions) return undefined
		// We need the ShowStyleBase to resolve sourceLayer types
		const ssb = UIShowStyleBases.findOne(nextShowStyleBaseId)
		if (!ssb) return undefined
		const config = ssb.abChannelDisplay
		const instances = PieceInstances.find({
			partInstanceId: nextPartInstance.instance._id,
			reset: { $ne: true },
		}).fetch()
		for (const pi of instances) {
			// Use configuration to determine if this piece should display AB channel
			if (!shouldDisplayAbChannel(pi, ssb, config)) continue
			const ab = pi.piece.abSessions
			if (!ab || ab.length === 0) continue
			for (const s of ab) {
				const pool = playlist.assignedAbSessions?.[s.poolName]
				if (!pool) continue
				const matches: ABSessionAssignment[] = []
				for (const key in pool) {
					const a = pool[key]
					if (a && a.sessionName === s.sessionName) matches.push(a)
				}
				const live = matches.find((m) => !m.lookahead)
				const la = matches.find((m) => m.lookahead)
				if (live) return String(live.playerId)
				if (la) return String(la.playerId)
			}
		}
		return undefined
	}, [nextPartInstance?.instance._id, nextShowStyleBaseId, playlist?.assignedAbSessions])

	if (playlist) {
		const expectedStart = PlaylistTiming.getExpectedStart(playlist.timing) || 0

		// Show countdown if it is the first segment and the current part is untimed:
		const currentSegmentIsFirst = currentSegment?._rank === 0
		const isFirstPieceAndNoDuration =
			(currentSegmentIsFirst && currentPartInstance?.instance.part.untimed) ||
			(currentSegment === undefined && nextPartInstance?.instance.part.untimed)

		// Precompute player icon elements to avoid nested ternaries in JSX
		let currentPlayerEl: JSX.Element | null = null
		if (currentClipPlayer) {
			const pid = String(currentClipPlayer).toUpperCase()
			// Check if it's a single alphanumeric character (0-9, A-Z)
			if (/^[A-Z0-9]$/.test(pid)) {
				currentPlayerEl = (
					<span className="director-screen__body__part__player">
						<img
							className="player-icon"
							src={`/icons/channels/${pid}.svg`}
							alt={t('Server {{id}}', { id: currentClipPlayer })}
						/>
					</span>
				)
			} else {
				currentPlayerEl = (
					<span className="director-screen__body__part__player">
						{t('Server')}: {currentClipPlayer}
					</span>
				)
			}
		}

		let nextPlayerEl: JSX.Element | null = null
		if (nextClipPlayer) {
			const pid = String(nextClipPlayer).toUpperCase()
			// Check if it's a single alphanumeric character (0-9, A-Z)
			if (/^[A-Z0-9]$/.test(pid)) {
				nextPlayerEl = (
					<span className="director-screen__body__part__player">
						<img
							className="player-icon"
							src={`/icons/channels/${pid}.svg`}
							alt={t('Server {{id}}', { id: nextClipPlayer })}
						/>
					</span>
				)
			} else {
				nextPlayerEl = (
					<span className="director-screen__body__part__player">
						{t('Server')}: {nextClipPlayer}
					</span>
				)
			}
		}

		return (
			<div className="director-screen">
				<DirectorScreenTop playlist={playlist} />
				<div className="director-screen__body">
					{
						// Current Part:
					}
					<div className="director-screen__body__part">
						{!isFirstPieceAndNoDuration ? (
							<>
								<div
									className={ClassNames('director-screen__body__segment-name', {
										live: currentSegment !== undefined,
									})}
								>
									<AdjustLabelFit
										label={currentSegment?.name || ''}
										width="80%"
										fontFamily="Roboto Flex"
										fontSize="0.9em"
										minFontWidth={70}
										defaultWidth={100}
										defaultOpticalSize={100}
										useLetterSpacing={false}
										hardCutText={true}
									/>
									{playlist.currentPartInfo?.partInstanceId ? (
										<span className="director-screen__body__segment__countdown">
											<CurrentPartOrSegmentRemaining
												currentPartInstanceId={playlist.currentPartInfo?.partInstanceId || null}
												heavyClassName="overtime"
												preferSegmentTime={true}
											/>
										</span>
									) : null}
								</div>

								{currentPartInstance && currentShowStyleBaseId && (
									<>
										<div className="director-screen__body__part__piece-icon">
											<PieceIconContainer
												partInstanceId={currentPartInstance.instance._id}
												showStyleBaseId={currentShowStyleBaseId}
												rundownIds={rundownIds}
												playlistActivationId={playlist?.activationId}
											/>
										</div>
										<div className="director-screen__body__part__piece-content">
											<div className="director-screen__body__part__piece-name">
												<PieceNameContainer
													partName={currentPartInstance.instance.part.title}
													partInstanceId={currentPartInstance.instance._id}
													showStyleBaseId={currentShowStyleBaseId}
													rundownIds={rundownIds}
													playlistActivationId={playlist?.activationId}
													autowidth={{
														label: '',
														width: '100%',
														fontFamily: 'Roboto Flex',
														fontSize: '1.5em',
														minFontWidth: 55,
														defaultWidth: 100,
														useLetterSpacing: false,
														defaultOpticalSize: 100,
													}}
												/>
												{currentPlayerEl}
											</div>
											<div className="director-screen__body__part__piece-countdown">
												<CurrentPartOrSegmentRemaining
													currentPartInstanceId={playlist.currentPartInfo?.partInstanceId ?? null}
													heavyClassName="overtime"
												/>
												<span className="auto-next-status">
													<AutoNextStatus />
												</span>{' '}
												<span className="freeze-counter">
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
												</span>
											</div>
										</div>
									</>
								)}
							</>
						) : expectedStart ? (
							<div className="director-screen__body__part__timeto-content">
								<div className="director-screen__body__part__timeto-countdown">
									<Timediff time={expectedStart - getCurrentTime()} />
								</div>
								<div className="director-screen__body__part__timeto-name">{t('Time to planned start')}</div>
							</div>
						) : null}
					</div>
					{
						// Next Part:
					}
					<div className="director-screen__body__part director-screen__body__part--next-part">
						<div
							className={ClassNames('director-screen__body__segment-name', {
								next: nextSegment !== undefined && nextSegment?._id !== currentSegment?._id,
								notext: nextSegment === undefined || nextSegment?._id === currentSegment?._id,
							})}
						>
							{nextSegment?._id === currentSegment?._id ? undefined : (
								<AdjustLabelFit
									label={nextSegment?.name || ''}
									width="80%"
									fontFamily="Roboto Flex"
									fontSize="0.9em"
									minFontWidth={70}
									defaultWidth={90}
									defaultOpticalSize={100}
									useLetterSpacing={false}
									hardCutText={true}
								/>
							)}
						</div>
						{nextPartInstance && nextShowStyleBaseId ? (
							<>
								{currentPartInstance?.instance.part.autoNext ? (
									<span
										className={ClassNames('director-screen__body__part__auto-icon', {
											'director-screen__body__part__auto-icon--notext':
												nextSegment === undefined || nextSegment?._id === currentSegment?._id,
										})}
									>
										{t('Auto')}
									</span>
								) : (
									<span
										className={ClassNames('director-screen__body__part__next-icon', {
											'director-screen__body__part__next-icon--notext':
												nextSegment === undefined || nextSegment?._id === currentSegment?._id,
										})}
									>
										{t('Next')}
									</span>
								)}
								<div className="director-screen__body__part__piece-icon">
									<PieceIconContainer
										partInstanceId={nextPartInstance.instance._id}
										showStyleBaseId={nextShowStyleBaseId}
										rundownIds={rundownIds}
										playlistActivationId={playlist?.activationId}
									/>
								</div>
								<div className="director-screen__body__part__piece-content">
									<div className="director-screen__body__part__piece-name">
										{nextPartInstance && nextShowStyleBaseId && nextPartInstance.instance.part.title ? (
											<PieceNameContainer
												partName={nextPartInstance.instance.part.title}
												partInstanceId={nextPartInstance.instance._id}
												showStyleBaseId={nextShowStyleBaseId}
												rundownIds={rundownIds}
												playlistActivationId={playlist?.activationId}
												autowidth={{
													label: '',
													width: '100%',
													fontFamily: 'Roboto Flex',
													fontSize: '1.5em',
													minFontWidth: 55,
													defaultWidth: 100,
													useLetterSpacing: false,
													defaultOpticalSize: 100,
												}}
											/>
										) : (
											'_'
										)}
										{nextPlayerEl}
									</div>
								</div>
							</>
						) : null}
					</div>
					<RundownStatusBar playlist={playlist} className="director-screen__bottom-bar" showPlaylistName={false} />
				</div>
			</div>
		)
	}
	return null
}
