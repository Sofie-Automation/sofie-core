export default function LocalInputIcon({
	inputIndex,
	abbreviation,
}: Readonly<{ inputIndex?: string; abbreviation?: string }>): JSX.Element {
	return (
		<div className="clock-view-piece-icon">
			<span className="local">
				{abbreviation !== undefined ? abbreviation : 'EVS'}
				{inputIndex ?? ''}
			</span>
		</div>
	)
}
