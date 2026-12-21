export function RemoteInputIcon({
	inputIndex,
	abbreviation,
}: {
	inputIndex?: string
	abbreviation?: string
}): JSX.Element {
	return (
		<div className="clock-view-piece-icon">
			<span className="remote">
				{abbreviation !== undefined ? abbreviation : 'LIVE'}
				{inputIndex ?? ''}
			</span>
		</div>
	)
}
