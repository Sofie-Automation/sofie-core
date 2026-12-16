import { describe, it, expect, vi } from 'vitest'
import { Fixture } from '../harness/fixtures.js'

vi.mock('#client-sdk/connection/lsgConnection.js', async () => vi.importActual('../harness/fakeConnection'))

// From LSG messages through the mapper and the managers to the client's state and events.
describe('end to end', () => {
	it('fills the client from the first messages without create events, then reports changes', () => {
		const { client, connection } = Fixture.client()
		const create = vi.fn()
		const update = vi.fn()
		client.on('partCreate', create)
		client.on('partUpdate', update)

		connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())
		expect(client.playlists.get('playlist0')?.parts.map((part) => part.id)).toEqual(['part0'])
		expect(create).not.toHaveBeenCalled()

		const event = Fixture.resolvedPlaylistEvent()
		event.rundowns[0].segments[0].parts[0].name = 'Renamed'
		connection.deliver('resolvedPlaylist', event)

		expect(update).toHaveBeenCalledTimes(1)
		expect(client.parts.get('part0')?.name).toBe('Renamed')
	})

	it('reports deactivation once activePlaylist says nothing is active', () => {
		const { client, connection } = Fixture.client()
		connection.deliver('studio', {
			event: 'studio',
			id: 'studio0',
			name: 'Studio',
			playlists: [
				{ id: 'playlist0', externalId: 'playlistExternal0', name: 'Playlist', activationStatus: 'activated' },
			],
		} as never)
		connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())
		connection.deliver('activePlaylist', Fixture.activePlaylistEvent())
		const deactivate = vi.fn()
		const partDelete = vi.fn()
		client.on('playlistDeactivate', deactivate)
		client.on('partDelete', partDelete)

		connection.deliver('studio', {
			event: 'studio',
			id: 'studio0',
			name: 'Studio',
			playlists: [
				{ id: 'playlist0', externalId: 'playlistExternal0', name: 'Playlist', activationStatus: 'deactivated' },
			],
		} as never)
		connection.deliver('activePlaylist', Fixture.activePlaylistEvent({ id: null }))

		expect(deactivate).toHaveBeenCalledTimes(1)
		expect(client.playlists.active).toBeUndefined()
		expect(client.parts.all()).toEqual([])
		expect(partDelete).not.toHaveBeenCalled()
	})
})
