import React from 'react'

/**
 * Shows how over/under follows from a timer and its anchor-based projection.
 * Both bars start at the current time, on the same scale.
 * The timer bar ends where the timer reaches zero,
 * and the projection bar ends where the anchor part is expected to start.
 */

const MINUTE_WIDTH = 72

const CASES = [
	{
		label: 'Under',
		timer: 6,
		parts: [
			{ label: 'Current part', minutes: 2 },
			{ label: 'Next part', minutes: 1.5 },
			{ label: 'Part', minutes: 2 },
		],
	},
	{
		label: 'Over',
		timer: 5,
		parts: [
			{ label: 'Current part', minutes: 2 },
			{ label: 'Next part', minutes: 1.5 },
			{ label: 'Part', minutes: 2.5 },
		],
	},
]

const barStyle = {
	height: 26,
	borderRadius: 3,
	fontSize: '0.8em',
	lineHeight: '26px',
	paddingLeft: 6,
	whiteSpace: 'nowrap',
	overflow: 'hidden',
	color: 'var(--ifm-color-white)',
}

const labelStyle = { fontSize: '0.85em', color: 'var(--ifm-color-emphasis-700)', paddingRight: '0.75em' }

function formatMinutes(minutes) {
	const totalSeconds = Math.round(Math.abs(minutes) * 60)
	const sign = minutes < 0 ? '−' : '+'
	return `${sign}${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`
}

function Case({ label, timer, parts }) {
	const projection = parts.reduce((total, part) => total + part.minutes, 0)
	const overUnder = projection - timer
	const isOver = overUnder > 0
	const width = Math.max(timer, projection) * MINUTE_WIDTH + 120

	return (
		<div className="margin-bottom--md">
			<strong>{label}</strong>
			<div
				style={{
					display: 'grid',
					gridTemplateColumns: 'max-content max-content',
					rowGap: 6,
					alignItems: 'center',
					marginTop: '0.4em',
				}}
			>
				<span style={labelStyle}>Timer</span>
				<div style={{ width }}>
					<div
						style={{
							...barStyle,
							width: timer * MINUTE_WIDTH,
							backgroundColor: 'var(--ifm-color-emphasis-300)',
							color: 'var(--ifm-color-emphasis-900)',
						}}
					>
						Reaches zero in {timer}:00
					</div>
				</div>

				<span style={labelStyle}>Projection</span>
				<div style={{ width, display: 'flex', alignItems: 'center' }}>
					{parts.map((part, i) => (
						<div
							key={i}
							title={part.label}
							style={{
								...barStyle,
								width: part.minutes * MINUTE_WIDTH,
								backgroundColor: 'var(--ifm-color-primary)',
								borderRight: '2px solid var(--ifm-background-color)',
							}}
						>
							{part.label}
						</div>
					))}
					<span style={{ ...labelStyle, paddingLeft: 6, paddingRight: 0, whiteSpace: 'nowrap' }}>◀ Anchor part</span>
				</div>

				<span style={labelStyle}>Over/under</span>
				<div style={{ width, display: 'flex', alignItems: 'center' }}>
					<div style={{ width: Math.min(timer, projection) * MINUTE_WIDTH, flexShrink: 0 }} />
					<div
						style={{
							...barStyle,
							width: Math.abs(overUnder) * MINUTE_WIDTH,
							flexShrink: 0,
							backgroundColor: isOver ? 'var(--ifm-color-danger)' : 'var(--ifm-color-warning)',
						}}
					/>
					<span style={{ ...labelStyle, paddingLeft: 6, paddingRight: 0, whiteSpace: 'nowrap' }}>
						{formatMinutes(overUnder)} {isOver ? 'over' : 'under'}
					</span>
				</div>
			</div>
		</div>
	)
}

export function ProjectionDiagram() {
	return (
		<div className="margin-bottom--md" style={{ overflowX: 'auto' }}>
			{CASES.map((c) => (
				<Case key={c.label} {...c} />
			))}
		</div>
	)
}
