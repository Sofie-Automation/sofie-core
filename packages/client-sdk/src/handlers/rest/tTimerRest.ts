import { PlaylistsApi, type TTimerIndex } from '@sofie-automation/openapi'
import { RestGroup } from './restGroup.js'

/** The t-timer actions. Sofie takes the countdown duration in seconds; these take milliseconds, like the rest of the client. */
export class TTimerRest extends RestGroup {
	private readonly api = new PlaylistsApi(this.config)

	async countdown(
		playlistId: string,
		timerIndex: TTimerIndex,
		durationMs: number,
		stopAtZero?: boolean,
		startPaused?: boolean
	): Promise<void> {
		return this.call(async () =>
			this.api.tTimerCountdown({
				playlistId,
				timerIndex,
				tTimerCountdownRequest: { duration: durationMs / 1000, stopAtZero, startPaused },
			})
		)
	}

	async freeRun(playlistId: string, timerIndex: TTimerIndex, startPaused?: boolean): Promise<void> {
		return this.call(async () =>
			this.api.tTimerFreeRun({ playlistId, timerIndex, tTimerFreeRunRequest: { startPaused } })
		)
	}

	async pause(playlistId: string, timerIndex: TTimerIndex): Promise<void> {
		return this.call(async () => this.api.tTimerPause({ playlistId, timerIndex }))
	}

	async resume(playlistId: string, timerIndex: TTimerIndex): Promise<void> {
		return this.call(async () => this.api.tTimerResume({ playlistId, timerIndex }))
	}

	async restart(playlistId: string, timerIndex: TTimerIndex): Promise<void> {
		return this.call(async () => this.api.tTimerRestart({ playlistId, timerIndex }))
	}

	async setProjectedTime(playlistId: string, timerIndex: TTimerIndex, time: number, paused?: boolean): Promise<void> {
		return this.call(async () =>
			this.api.tTimerProjectedTime({ playlistId, timerIndex, tTimerProjectedTimeRequest: { time, paused } })
		)
	}

	async setProjectedDuration(
		playlistId: string,
		timerIndex: TTimerIndex,
		durationMs: number,
		paused?: boolean
	): Promise<void> {
		return this.call(async () =>
			this.api.tTimerProjectedDuration({
				playlistId,
				timerIndex,
				tTimerProjectedDurationRequest: { duration: durationMs, paused },
			})
		)
	}

	async setAnchorPart(playlistId: string, timerIndex: TTimerIndex, partId: string): Promise<void> {
		return this.call(async () =>
			this.api.tTimerProjectedAnchorPart({ playlistId, timerIndex, tTimerProjectedAnchorPartRequest: { partId } })
		)
	}

	async clearProjection(playlistId: string, timerIndex: TTimerIndex): Promise<void> {
		return this.call(async () => this.api.tTimerProjectedClear({ playlistId, timerIndex }))
	}
}
