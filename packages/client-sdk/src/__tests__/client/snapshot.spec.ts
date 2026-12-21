import { describe, it, expect, vi } from 'vitest'
import { Fixture } from '../harness/fixtures.js'

vi.mock('#client-sdk/connection/lsgConnection.js', async () => vi.importActual('../harness/fakeConnection'))

describe('snapshot', () => {
	describe('what it keeps', () => {
		it('keeps every structure, through a JSON string', () => {
			const { client } = Fixture.client()
			Fixture.fillEverything(client)

			expect(Fixture.snapshotOf(client).toJSON()).toEqual(client.toJSON())
		})

		it('keeps a snapshot of a snapshot the same', () => {
			const { client } = Fixture.client()
			Fixture.fillEverything(client)
			const first = Fixture.snapshotOf(client)

			expect(Fixture.snapshotOf(first).toJSON()).toEqual(first.toJSON())
		})
	})

	describe('the loaded client', () => {
		it('emits no create events while loading, then clientReady', async () => {
			const { client } = Fixture.client()
			Fixture.fillEverything(client)
			const { client: copy } = Fixture.client({ snapshot: client.toJSON() })
			const created = vi.fn()
			const ready = vi.fn()
			copy.on('playlistCreate', created)
			copy.on('clientReady', ready)
			await Fixture.settle()

			expect(created).not.toHaveBeenCalled()
			expect(ready).toHaveBeenCalledTimes(1)
		})
	})
})
