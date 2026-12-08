import React from 'react'

/**
 * Shows the effect of each setDuration() call on a countdown.
 * Every row starts from the same countdown: started at 5 minutes, 1 minute ago.
 * The whole bar is `original`, the grey part is `current`, and the coloured part is what has been counted so far.
 */

const MINUTE_WIDTH = 18

const ROWS = [
	{ call: null, label: 'Before any call', original: 5, current: 4 },
	{ call: 'setDuration(10 min)', original: 10, current: 10, note: 'Starts over, nothing counted yet' },
	{ call: 'setDuration({ current: 2 min })', original: 5, current: 2 },
	{ call: 'setDuration({ original: 10 min, current: 2 min })', original: 10, current: 2 },
	{ call: 'setDuration({ original: 10 min })', original: 10, current: 9, note: 'Counted so far keeps its length' },
]

const countedStyle = {
	backgroundColor: 'var(--ifm-color-primary)',
}

const currentStyle = {
	backgroundColor: 'var(--ifm-color-emphasis-400)',
}

// A thin line between minutes, so the bar can be read as a number of minutes
const minuteTicks = {
	backgroundImage: `repeating-linear-gradient(to right, transparent 0 ${MINUTE_WIDTH - 1}px, rgba(255, 255, 255, 0.5) ${MINUTE_WIDTH - 1}px ${MINUTE_WIDTH}px)`,
}

function Swatch({ style }) {
	return (
		<span
			style={{
				...style,
				display: 'inline-block',
				width: '0.9em',
				height: '0.9em',
				verticalAlign: 'middle',
				marginRight: '0.4em',
				borderRadius: 2,
			}}
		/>
	)
}

function Bar({ original, current }) {
	const counted = original - current
	return (
		<div
			style={{
				display: 'flex',
				width: original * MINUTE_WIDTH,
				height: 18,
				border: '1px solid var(--ifm-color-emphasis-600)',
				borderRadius: 3,
				overflow: 'hidden',
			}}
			title={`original ${original}:00, current ${current}:00`}
		>
			<div style={{ ...countedStyle, ...minuteTicks, width: counted * MINUTE_WIDTH }} />
			<div style={{ ...currentStyle, ...minuteTicks, width: current * MINUTE_WIDTH }} />
		</div>
	)
}

export function SetDurationDiagram() {
	return (
		<div className="margin-bottom--md">
			<p>
				<Swatch style={countedStyle} />
				Counted so far (<code>original</code> − <code>current</code>)
				<Swatch style={{ ...currentStyle, marginLeft: '1.5em' }} />
				<code>current</code>
				<span style={{ marginLeft: '1.5em' }}>Whole bar: </span>
				<code>original</code>
			</p>
			<table>
				<thead>
					<tr>
						<th>Call</th>
						<th>Afterwards</th>
					</tr>
				</thead>
				<tbody>
					{ROWS.map((row) => (
						<tr key={row.call ?? row.label}>
							<td>
								{row.call ? <code style={{ whiteSpace: 'nowrap' }}>{row.call}</code> : <em>{row.label}</em>}
								{row.note && (
									<div style={{ fontSize: '0.85em', color: 'var(--ifm-color-emphasis-700)' }}>{row.note}</div>
								)}
							</td>
							<td>
								<Bar original={row.original} current={row.current} />
								<div style={{ fontSize: '0.85em', color: 'var(--ifm-color-emphasis-700)', whiteSpace: 'nowrap' }}>
									<code>original</code> {row.original}:00, <code>current</code> {row.current}:00
								</div>
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	)
}
