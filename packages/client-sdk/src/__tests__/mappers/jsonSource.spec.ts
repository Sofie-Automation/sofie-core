import { describe, it, expect, vi } from 'vitest'
import { LSGHandler } from '#client-sdk/handlers/lsgHandler.js'
import { JsonSource } from '#client-sdk/mappers/json/jsonSource.js'
import { Fixture } from '../harness/fixtures.js'

vi.mock('#client-sdk/connection/lsgConnection.js', async () => vi.importActual('../harness/fakeConnection'))

describe('JsonSource', () => {
	it('loads what client.toJSON wrote into another client, silently', () => {
		const { client } = Fixture.client()
		Fixture.fillEverything(client)
		const { client: copy } = Fixture.client()
		const created = vi.fn()
		copy.on('playlistCreate', created)

		new LSGHandler(copy, new JsonSource(client.toJSON()), 'all', 0)

		expect(copy.toJSON()).toEqual(client.toJSON())
		expect(created).not.toHaveBeenCalled()
	})
})
