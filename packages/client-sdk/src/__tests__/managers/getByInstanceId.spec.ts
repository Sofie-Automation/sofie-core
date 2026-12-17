import { describe, it, expect, vi } from 'vitest'
import { Fixture } from '../harness/fixtures.js'

vi.mock('#client-sdk/connection/lsgConnection.js', async () => vi.importActual('../harness/fakeConnection'))

describe('getByInstanceId', () => {
	it('finds a part and a piece by their instance id', () => {
		const { client } = Fixture.client()
		Fixture.fill(client)

		expect(client.parts.getByInstanceId('part0Instance')).toBe(client.parts.get('part0'))
		expect(client.pieces.getByInstanceId('pieceInstance0')).toBe(client.pieces.get('piece0'))
	})

	it('gives undefined for an instance id that is not cached', () => {
		const { client } = Fixture.client()
		Fixture.fill(client)

		expect(client.parts.getByInstanceId('unknown')).toBeUndefined()
		expect(client.pieces.getByInstanceId('unknown')).toBeUndefined()
	})
})
