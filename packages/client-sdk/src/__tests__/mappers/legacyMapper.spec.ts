import { describe, it, expect, vi } from 'vitest'
import { EntityType } from '#client-sdk/contracts/entities.js'
import { Fixture } from '../harness/fixtures.js'

describe('LegacyMapper', () => {
	describe('upserts and removes', () => {
		it('sends a change as a normal upsert', () => {
			const { mapper, connection } = Fixture.mapper()
			const playlists = vi.fn()
			mapper.on(EntityType.PLAYLIST, playlists)
			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())

			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent({ name: 'Renamed' }))

			expect(playlists).toHaveBeenLastCalledWith({
				type: 'upsert',
				entity: expect.objectContaining({ name: 'Renamed' }),
				sync: false,
			})
		})
	})

	describe('topics', () => {
		it('turns a back-timed playlist into the back-time mode', () => {
			const { mapper, connection } = Fixture.mapper()
			const playlists = vi.fn()
			mapper.on(EntityType.PLAYLIST, playlists)

			connection.deliver(
				'resolvedPlaylist',
				Fixture.resolvedPlaylistEvent({ timing: { type: 'back', expectedEnd: 5 } })
			)

			expect(playlists.mock.calls[0][0].entity.timing).toMatchObject({ mode: 'back-time', expectedEnd: 5 })
		})

		it('adds the playlist timers', () => {
			const { mapper, connection } = Fixture.mapper()
			const playlists = vi.fn()
			mapper.on(EntityType.PLAYLIST, playlists)
			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())
			const remainingDuration = { paused: false, zeroTime: 5000 }
			const timeInHand = { paused: true, duration: 2000 }

			connection.deliver(
				'activePlaylist',
				Fixture.activePlaylistEvent({
					timing: { timingMode: 'duration', remainingDuration, estimatedEnd: null, timeInHand },
				})
			)

			expect(playlists.mock.lastCall?.[0].entity.timing).toMatchObject({
				remainingDuration,
				estimatedEnd: null,
				timeInHand,
			})
		})

		it('lists the studio and its playlists', () => {
			const { mapper, connection } = Fixture.mapper()
			const studios = vi.fn()
			const playlists = vi.fn()
			mapper.on(EntityType.STUDIO, studios)
			mapper.on(EntityType.PLAYLIST, playlists)

			connection.deliver('studio', {
				event: 'studio',
				id: 'studio0',
				name: 'Studio',
				playlists: [
					{
						id: 'playlist0',
						externalId: 'playlistExternal0',
						name: 'Playlist',
						activationStatus: 'deactivated',
					},
				],
			} as never)

			expect(studios.mock.calls[0][0].entity).toEqual(Fixture.studio())
			expect(playlists.mock.calls[0][0].entity).toEqual(Fixture.playlist({ studioId: 'studio0' }))
		})
	})
})
