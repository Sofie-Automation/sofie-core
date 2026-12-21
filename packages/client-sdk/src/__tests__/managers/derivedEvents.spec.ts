import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NotificationSeverity, PackageStatus } from '@sofie-automation/live-status-gateway-api/dist'
import { Fixture } from '../harness/fixtures.js'

vi.mock('#client-sdk/connection/lsgConnection.js', async () => vi.importActual('../harness/fakeConnection'))

describe('derived events', () => {
	describe('playlists', () => {
		it('emits activate, mode change and deactivate', () => {
			const { client } = Fixture.client()
			const activate = vi.fn()
			const mode = vi.fn()
			const deactivate = vi.fn()
			client.on('playlistActivate', activate)
			client.on('playlistModeChange', mode)
			client.on('playlistDeactivate', deactivate)

			client.playlists.apply({ type: 'upsert', entity: Fixture.playlist() })
			client.playlists.apply({ type: 'upsert', entity: Fixture.playlist({ activationStatus: 'rehearsal' }) })
			client.playlists.apply({ type: 'upsert', entity: Fixture.playlist({ activationStatus: 'activated' }) })
			client.playlists.apply({ type: 'upsert', entity: Fixture.playlist({ activationStatus: 'deactivated' }) })

			expect(activate).toHaveBeenCalledTimes(1)
			expect(mode).toHaveBeenCalledTimes(1)
			expect(deactivate).toHaveBeenCalledTimes(1)
		})

		it('emits activate for a playlist created active, and deactivate when it is deleted', () => {
			const { client } = Fixture.client()
			const activate = vi.fn()
			const deactivate = vi.fn()
			client.on('playlistActivate', activate)
			client.on('playlistDeactivate', deactivate)

			client.playlists.apply({ type: 'upsert', entity: Fixture.playlist({ activationStatus: 'activated' }) })
			client.playlists.apply({ type: 'remove', id: 'playlist0' })

			expect(activate).toHaveBeenCalledTimes(1)
			expect(deactivate).toHaveBeenCalledTimes(1)
		})
	})

	describe('pieces', () => {
		it('emits start and end as the piece goes on and off air', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const start = vi.fn()
			const end = vi.fn()
			client.on('pieceStart', start)
			client.on('pieceEnd', end)

			client.pieces.apply({ type: 'upsert', entity: Fixture.piece({ isActive: true }) })
			client.pieces.apply({ type: 'upsert', entity: Fixture.piece({ isActive: false }) })

			expect(start).toHaveBeenCalledTimes(1)
			expect(end).toHaveBeenCalledTimes(1)
		})

		it('emits start for a piece created on air, and end when it is deleted on air', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const start = vi.fn()
			const end = vi.fn()
			client.on('pieceStart', start)
			client.on('pieceEnd', end)

			client.pieces.apply({ type: 'upsert', entity: Fixture.piece({ id: 'adLibbed', isActive: true }) })
			client.pieces.apply({ type: 'remove', id: 'adLibbed' })

			expect(start).toHaveBeenCalledTimes(1)
			expect(end).toHaveBeenCalledTimes(1)
		})
	})

	it('emits AB session start and end on create and delete', () => {
		const { client } = Fixture.client()
		Fixture.fill(client)
		const start = vi.fn()
		const end = vi.fn()
		client.on('abSessionStart', start)
		client.on('abSessionEnd', end)

		client.abSessions.apply({ type: 'upsert', entity: Fixture.abSession() })
		client.abSessions.apply({ type: 'remove', id: 'pool:session' })

		expect(start).toHaveBeenCalledTimes(1)
		expect(end).toHaveBeenCalledTimes(1)
	})

	it('emits a package status change with the previous status', () => {
		const { client } = Fixture.client()
		Fixture.fill(client)
		const change = vi.fn()
		client.on('packageStatusChange', change)

		client.packages.apply({ type: 'upsert', entity: Fixture.package() })
		client.packages.apply({ type: 'upsert', entity: Fixture.package({ thumbnailUrl: 'x' }) })
		client.packages.apply({ type: 'upsert', entity: Fixture.package({ status: PackageStatus.SOURCE_MISSING }) })

		expect(change).toHaveBeenCalledTimes(1)
		expect(change).toHaveBeenCalledWith(client.packages.get('piece0:clip'), PackageStatus.OK)
	})

	it('emits a notification severity change with the previous severity', () => {
		const { client } = Fixture.client()
		const change = vi.fn()
		client.on('notificationSeverityChange', change)

		client.notifications.apply({ type: 'upsert', entity: Fixture.notification() })
		client.notifications.apply({ type: 'upsert', entity: Fixture.notification({ message: 'Changed' }) })
		client.notifications.apply({
			type: 'upsert',
			entity: Fixture.notification({ severity: NotificationSeverity.ERROR }),
		})

		expect(change).toHaveBeenCalledTimes(1)
		expect(change).toHaveBeenCalledWith(client.notifications.get('notification0'), NotificationSeverity.INFO)
	})

	describe('t-timers', () => {
		const countdown = { type: 'countdown', duration: 60000, stopAtZero: true }
		const running = (zeroTime: number) => ({ paused: false, zeroTime })
		const paused = { paused: true, duration: 30000 }

		beforeEach(() => vi.useFakeTimers({ now: 0, toNotFake: ['queueMicrotask', 'nextTick'] }))
		afterEach(() => vi.useRealTimers())

		it('emits start, pause, resume and stop', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const events: string[] = []
			for (const event of ['tTimerStart', 'tTimerPause', 'tTimerResume', 'tTimerStop'] as const) {
				client.on(event, () => events.push(event))
			}

			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer() })
			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer({ mode: countdown, state: running(60000) }) })
			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer({ mode: countdown, state: paused }) })
			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer({ mode: countdown, state: running(90000) }) })
			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer({ mode: countdown, state: null }) })

			expect(events).toEqual(['tTimerStart', 'tTimerPause', 'tTimerResume', 'tTimerStop'])
		})

		it('emits a mode change with the previous mode', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const change = vi.fn()
			client.on('tTimerModeChange', change)

			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer({ mode: countdown }) })
			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer({ mode: { ...countdown } }) })
			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer({ mode: { type: 'freeRun' } }) })

			expect(change).toHaveBeenCalledTimes(1)
			expect(change).toHaveBeenCalledWith(client.tTimers.get('playlist0:1'), countdown)
		})

		it('emits zero when a running t-timer reaches its zero time', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const zero = vi.fn()
			client.on('tTimerZero', zero)

			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer({ mode: countdown, state: running(1000) }) })
			vi.advanceTimersByTime(999)
			expect(zero).not.toHaveBeenCalled()
			vi.advanceTimersByTime(1)

			expect(zero).toHaveBeenCalledTimes(1)
		})

		it('moves zero when the zero time changes, and cancels it when paused', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const zero = vi.fn()
			client.on('tTimerZero', zero)

			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer({ mode: countdown, state: running(1000) }) })
			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer({ mode: countdown, state: running(2000) }) })
			vi.advanceTimersByTime(1000)
			expect(zero).not.toHaveBeenCalled()

			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer({ mode: countdown, state: paused }) })
			vi.advanceTimersByTime(5000)
			expect(zero).not.toHaveBeenCalled()
		})

		it('emits stop when a running t-timer is deleted, and cancels its zero', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const stop = vi.fn()
			const zero = vi.fn()
			client.on('tTimerStop', stop)
			client.on('tTimerZero', zero)

			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer({ mode: countdown, state: running(1000) }) })
			client.tTimers.apply({ type: 'remove', id: 'playlist0:1' })
			vi.advanceTimersByTime(1000)

			expect(stop).toHaveBeenCalledTimes(1)
			expect(zero).not.toHaveBeenCalled()
		})
	})
})
