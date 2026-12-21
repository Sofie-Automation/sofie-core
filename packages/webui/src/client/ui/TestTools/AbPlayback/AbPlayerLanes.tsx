import { Fragment, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import Classnames from 'classnames'
import type { AbPlayerId } from '@sofie-automation/blueprints-integration'
import type {
	AbPlaybackDebugInfo,
	AbPlaybackPoolDebugInfo,
} from '@sofie-automation/corelib/dist/dataModel/AbPlaybackDebug'
import { LOOKAHEAD_START, formatRelativeTime } from './common.js'
import { SESSION_STATUS_LABELS, type SessionRow, type SessionStatus } from './sessionRows.js'

/** Proportion of the track used for the time axis. The rest is used for lookahead sessions */
const TRACK_TIME_PORTION = 0.82
const TRACK_LOOKAHEAD_START = 0.86

interface LaneBar {
	row: SessionRow
	left: number
	width: number
	gapBeforeWidth: number
	openEnded: boolean
	subRow: number
}

interface Lane {
	key: string
	label: string
	disabled: boolean
	bars: LaneBar[]
	subRowCount: number
}

function chooseTickStep(span: number): number {
	const steps = [100, 250, 500, 1000, 2000, 5000, 10000, 15000, 30000, 60000, 120000, 300000, 600000, 1800000]
	return steps.find((step) => span / step <= 8) ?? 3600000
}

export function AbPlayerLanes({
	debug,
	pool,
	sessionRows,
	selectedSessionId,
	setSelectedSessionId,
}: Readonly<{
	debug: AbPlaybackDebugInfo
	pool: AbPlaybackPoolDebugInfo
	sessionRows: SessionRow[]
	selectedSessionId: string | null
	setSelectedSessionId: (id: string | null) => void
}>): JSX.Element {
	const { t } = useTranslation()

	const now = debug.now
	const safeNow = now + debug.resolverOptions.nowWindow
	const idealGapBefore = debug.resolverOptions.idealGapBefore

	const { lanes, ticks, toPosition } = useMemo(() => {
		// Calculate the visible time range
		const times: number[] = [now, safeNow]
		for (const row of sessionRows) {
			if (row.request.start !== LOOKAHEAD_START) times.push(row.request.start - idealGapBefore)
			if (row.request.end !== undefined) times.push(row.request.end)
		}
		let rangeStart = Math.min(...times)
		let rangeEnd = Math.max(...times)
		const padding = Math.max((rangeEnd - rangeStart) * 0.05, 1000)
		rangeStart -= padding
		rangeEnd += padding

		const toPosition = (time: number) =>
			Math.max(0, Math.min(1, (time - rangeStart) / (rangeEnd - rangeStart))) * TRACK_TIME_PORTION

		// Build the lanes
		const lanes: Lane[] = pool.players.map((player) => ({
			key: String(player.playerId),
			label: String(player.playerId),
			disabled: !player.enabled,
			bars: [],
			subRowCount: 1,
		}))
		const unassignedLane: Lane = {
			key: '__unassigned',
			label: t('Unassigned'),
			disabled: false,
			bars: [],
			subRowCount: 1,
		}
		const getLane = (playerId: AbPlayerId | undefined): Lane => {
			if (playerId === undefined) return unassignedLane

			let lane = lanes.find((l) => l.key === String(playerId))
			if (!lane) {
				// This shouldn't happen, but make sure it is visible
				lane = { key: String(playerId), label: `${playerId} (?)`, disabled: false, bars: [], subRowCount: 1 }
				lanes.push(lane)
			}
			return lane
		}

		const sortedRows = [...sessionRows].sort((a, b) => a.request.start - b.request.start)
		for (const row of sortedRows) {
			const lane = getLane(row.request.playerId)

			if (row.request.lookaheadRank !== undefined) {
				const lookaheadCount = lane.bars.filter((b) => b.row.request.lookaheadRank !== undefined).length
				lane.bars.push({
					row,
					left: TRACK_LOOKAHEAD_START,
					width: 1 - TRACK_LOOKAHEAD_START,
					gapBeforeWidth: 0,
					openEnded: false,
					subRow: lookaheadCount,
				})
			} else {
				const left = toPosition(row.request.start)
				const right = row.request.end !== undefined ? toPosition(row.request.end) : TRACK_TIME_PORTION

				// Find the first sub-row which this fits in
				const timedBars = lane.bars.filter((b) => b.row.request.lookaheadRank === undefined)
				let subRow = 0
				while (
					timedBars.some(
						(b) => b.subRow === subRow && (b.row.request.end === undefined || b.row.request.end > row.request.start)
					)
				) {
					subRow++
				}

				lane.bars.push({
					row,
					left,
					width: Math.max(right - left, 0.002),
					gapBeforeWidth: left - toPosition(row.request.start - idealGapBefore),
					openEnded: row.request.end === undefined,
					subRow,
				})
			}

			lane.subRowCount = Math.max(lane.subRowCount, ...lane.bars.map((b) => b.subRow + 1))
		}
		lanes.push(unassignedLane)

		// Build the ticks
		const tickStep = chooseTickStep(rangeEnd - rangeStart)
		const ticks: number[] = []
		for (let tick = now + Math.ceil((rangeStart - now) / tickStep) * tickStep; tick <= rangeEnd; tick += tickStep) {
			ticks.push(tick)
		}

		return { lanes, ticks, toPosition }
	}, [sessionRows, pool, now, safeNow, idealGapBefore, t])

	const toPercent = (proportion: number) => `${proportion * 100}%`

	return (
		<div className="testtools-ab-lanes">
			<div className="testtools-ab-lanes__legend">
				{(['kept', 'moved', 'new', 'lookahead', 'failed', 'failedOptional'] as SessionStatus[]).map((status) => (
					<span key={status} className="testtools-ab-lanes__legend-item">
						<span className={`testtools-ab-lanes__swatch testtools-ab-status--${status}`} />
						{SESSION_STATUS_LABELS[status]}
					</span>
				))}
				<span className="testtools-ab-lanes__legend-item">
					<span className="testtools-ab-lanes__swatch testtools-ab-lanes__swatch--gap" />
					{t('Ideal gap before')}
				</span>
			</div>

			<div className="testtools-ab-lanes__row testtools-ab-lanes__row--axis">
				<div className="testtools-ab-lanes__label">{t('Player')}</div>
				<div className="testtools-ab-lanes__track">
					{ticks.map((tick) => (
						<span key={tick} className="testtools-ab-lanes__tick" style={{ left: toPercent(toPosition(tick)) }}>
							{formatRelativeTime(tick, now)}
						</span>
					))}
					<span
						className="testtools-ab-lanes__tick testtools-ab-lanes__tick--lookahead"
						style={{ left: toPercent(TRACK_LOOKAHEAD_START) }}
					>
						{t('Lookahead')}
					</span>
				</div>
			</div>

			{lanes.map((lane) => (
				<div
					key={lane.key}
					className={Classnames('testtools-ab-lanes__row', {
						'testtools-ab-lanes__row--disabled': lane.disabled,
					})}
				>
					<div className="testtools-ab-lanes__label">
						{lane.label}
						{lane.disabled ? <small> ({t('disabled')})</small> : null}
					</div>
					<div className="testtools-ab-lanes__track" style={{ height: `${lane.subRowCount * 30 + 4}px` }}>
						<span className="testtools-ab-lanes__marker" style={{ left: toPercent(toPosition(now)) }} />
						<span
							className="testtools-ab-lanes__marker testtools-ab-lanes__marker--safe"
							style={{ left: toPercent(toPosition(safeNow)) }}
						/>
						<span
							className="testtools-ab-lanes__divider"
							style={{ left: toPercent((TRACK_TIME_PORTION + TRACK_LOOKAHEAD_START) / 2) }}
						/>

						{lane.bars.map((bar) => (
							<Fragment key={bar.row.request.id}>
								{bar.gapBeforeWidth > 0 ? (
									<span
										className="testtools-ab-lanes__gap"
										style={{
											left: toPercent(bar.left - bar.gapBeforeWidth),
											width: toPercent(bar.gapBeforeWidth),
											top: `${bar.subRow * 30 + 2}px`,
										}}
									/>
								) : null}
								<button
									type="button"
									className={Classnames('testtools-ab-lanes__bar', `testtools-ab-status--${bar.row.status}`, {
										'testtools-ab-lanes__bar--open': bar.openEnded,
										'testtools-ab-lanes__bar--selected': bar.row.request.id === selectedSessionId,
									})}
									style={{
										left: toPercent(bar.left),
										width: toPercent(bar.width),
										top: `${bar.subRow * 30 + 2}px`,
									}}
									title={describeSessionRow(bar.row, now)}
									onClick={() =>
										setSelectedSessionId(bar.row.request.id === selectedSessionId ? null : bar.row.request.id)
									}
								>
									{bar.row.request.lookaheadRank !== undefined ? `#${bar.row.request.lookaheadRank} ` : ''}
									{bar.row.request.name}
								</button>
							</Fragment>
						))}
					</div>
				</div>
			))}

			<div className="testtools-ab-lanes__footnote">
				{t('Times are relative to the resolver now. The solid line is now, the dashed line is safeNow.')}
			</div>
		</div>
	)
}

function describeSessionRow(row: SessionRow, now: number): string {
	const lines = [
		`${row.request.name} (${row.request.id})`,
		`Status: ${SESSION_STATUS_LABELS[row.status]}`,
		`Player: ${row.request.playerId ?? '-'} (previous: ${row.previous?.playerId ?? '-'})`,
		`Start: ${formatRelativeTime(row.request.start, now)}, End: ${formatRelativeTime(row.request.end, now)}`,
	]
	if (row.request.optional) lines.push('Optional')
	if (row.request.lookaheadRank !== undefined) lines.push(`Lookahead rank: ${row.request.lookaheadRank}`)
	if (row.request.pieceNames.length) lines.push(`Pieces: ${row.request.pieceNames.join(', ')}`)
	return lines.join('\n')
}
