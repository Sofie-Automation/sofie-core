import type { PartInstanceId, RundownPlaylistId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { Timediff } from '../ClockView/Timediff.js'
import { TimerValueMode, usePlaylistTimingValue } from '../RundownView/RundownTiming/usePlaylistTimingValue.js'

export interface IPropsHeader {
	playlistId: RundownPlaylistId
	partInstanceId: PartInstanceId
}

/**
 * The time until the clip of the on-air part freezes on its last frame, as the server publishes it
 * (`freezeCountdown`). Nothing while the clip does not freeze, or has frozen.
 */
export function PieceCountdownContainer(props: Readonly<IPropsHeader>): JSX.Element | null {
	// drawn again at the moment the countdown's own second changes
	const freezeCountdown = usePlaylistTimingValue(props.playlistId, 'freezeCountdown', TimerValueMode.Duration, {
		forPartInstanceId: props.partInstanceId,
	})

	if (freezeCountdown !== null && freezeCountdown > 0) {
		return (
			<>
				<Timediff time={freezeCountdown} />
				<img className="freeze-icon" src="/icons/freeze-presenter-screen.svg" />
			</>
		)
	}
	return null
}
