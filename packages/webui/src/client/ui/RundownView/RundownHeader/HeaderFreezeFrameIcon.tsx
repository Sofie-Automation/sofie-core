import type { PartInstanceId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { FreezeFrameIcon } from '../../../lib/ui/icons/freezeFrame.js'
import { RundownUtils } from '../../../lib/rundown.js'
import { useRundownPlaylistId } from '../../RundownPlaylistContext.js'
import { TimerValueMode, usePlaylistTimingValue } from '../RundownTiming/usePlaylistTimingValue.js'

/**
 * The snowflake for an on-air Part whose clip freezes on its last frame, with the time until it freezes, as the server
 * publishes it (`freezeCountdown`). Once the clip has frozen, the snowflake alone. Nothing while the clip does not
 * freeze.
 */
export function HeaderFreezeFrameIcon({ partInstanceId }: { partInstanceId: PartInstanceId }): JSX.Element | null {
	const playlistId = useRundownPlaylistId()
	// drawn again at the moment the countdown's own second changes
	const freezeCountdown = usePlaylistTimingValue(playlistId, 'freezeCountdown', TimerValueMode.Duration, {
		forPartInstanceId: partInstanceId,
	})

	if (freezeCountdown === null) return null

	return (
		<>
			<FreezeFrameIcon className="freeze-frame-icon" />
			{freezeCountdown > 0 && (
				<span className="freeze-frame-countdown" role="timer">
					{RundownUtils.formatDiffToTimecodeCountdown(-freezeCountdown)}
				</span>
			)}
		</>
	)
}
