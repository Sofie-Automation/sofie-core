import { describe, it, expect, vi } from 'vitest'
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
})
