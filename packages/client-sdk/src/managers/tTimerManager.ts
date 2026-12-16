import { compareStructural } from 'mobx'
import { BaseManager } from './base.js'
import { TTimer } from '#client-sdk/structures/tTimer.js'
import type { TTimerEntity } from '#client-sdk/contracts/entities.js'
import { SofieClient } from '#client-sdk/client/index.js'

/**
 * The longest delay setTimeout supports: the largest signed 32-bit integer, about 24.8 days.
 * Longer delays overflow and fire right away, so zero times further ahead are not scheduled.
 */
const MAX_TIMEOUT_MS = 0x7fffffff

/** Holds the active playlist's t-timers: read them with get and all. */
export class TTimerManager extends BaseManager<TTimer, TTimerEntity> {
	// No create, update or delete events: every playlist always has the same three t-timers.
	protected override readonly events = {}

	/** The pending tTimerZero of every running t-timer, so a change can move or cancel it. */
	private readonly zeroTimeouts = new Map<string, ReturnType<typeof setTimeout>>()

	constructor(client: SofieClient) {
		super(client, TTimer)
		this.linkToParent(client.playlists, 'playlistId')
	}

	/** T-timers have no rank: they are ordered by their index. */
	protected override rankOf(timer: TTimerEntity): number {
		return timer.index
	}

	protected override onCreate(created: TTimer): void {
		if (created.isRunning) this.emit('tTimerStart', created)
		this.scheduleZero(created)
	}

	protected override onUpdate(old: TTimer, current: TTimer): void {
		const wasStopped = !old.isRunning && !old.isPaused
		if (current.isRunning) {
			if (wasStopped) this.emit('tTimerStart', current)
			else if (old.isPaused) this.emit('tTimerResume', current)
		} else if (current.isPaused) {
			if (old.isRunning) this.emit('tTimerPause', current)
		} else if (!wasStopped) {
			this.emit('tTimerStop', current)
		}

		// Only on update: a created or deleted t-timer has no mode to change from or to.
		if (!compareStructural(old.mode, current.mode)) this.emit('tTimerModeChange', current, old.mode)

		this.scheduleZero(current)
	}

	protected override onDelete(deleted: TTimer): void {
		if (deleted.isRunning || deleted.isPaused) this.emit('tTimerStop', deleted)
		this.cancelZero(deleted)
	}

	/** Schedules tTimerZero for a running t-timer whose zero time is still ahead, replacing any earlier one. */
	private scheduleZero(timer: TTimer): void {
		this.cancelZero(timer)

		const state = timer.state
		if (!timer.isRunning || !state || !('zeroTime' in state)) return
		const delay = state.zeroTime - Date.now()
		if (delay <= 0 || delay > MAX_TIMEOUT_MS) return

		this.zeroTimeouts.set(
			timer.id,
			setTimeout(() => {
				this.zeroTimeouts.delete(timer.id)
				this.emit('tTimerZero', timer)
			}, delay)
		)
	}

	private cancelZero(timer: TTimer): void {
		clearTimeout(this.zeroTimeouts.get(timer.id))
		this.zeroTimeouts.delete(timer.id)
	}
}
