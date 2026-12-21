import { describe, it, expect, vi } from 'vitest'
import { SofieClient } from '#client-sdk/client/index.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'
import { Fixture } from '../harness/fixtures.js'

vi.mock('#client-sdk/connection/lsgConnection.js', async () => vi.importActual('../harness/fakeConnection'))

describe('SofieClient', () => {
	describe('connection lifecycle', () => {
		it('connects on construction', () => {
			const { connection } = Fixture.client()

			expect(connection.connect).toHaveBeenCalledTimes(1)
		})

		it('emits clientReady on the first sync only', () => {
			const { client, connection } = Fixture.client()
			const ready = vi.fn()
			client.on('clientReady', ready)

			connection.deliver('synced')
			connection.deliver('synced')

			expect(ready).toHaveBeenCalledTimes(1)
			expect(ready).toHaveBeenCalledWith(client)
		})

		it('forwards connected, disconnected and log events', () => {
			const { client, connection } = Fixture.client()
			const events: unknown[][] = []
			for (const event of ['connected', 'disconnected', 'debug', 'warn', 'error'] as const) {
				client.on(event, (...args: unknown[]) => events.push([event, ...args]))
			}
			const error = new Error('boom')

			connection.deliver('connected')
			connection.deliver('debug', 'hello')
			connection.deliver('warn', 'careful')
			connection.deliver('error', error)
			connection.deliver('disconnected')

			expect(events).toEqual([
				['connected'],
				['debug', '[LSG] hello'],
				['warn', '[LSG] careful'],
				['error', error],
				['disconnected'],
			])
		})

		it('works without options, with Sofie on localhost', async () => {
			const fetchMock = vi
				.spyOn(globalThis, 'fetch')
				.mockImplementation(async () => new Response(JSON.stringify({ status: 200 }), { status: 200 }))
			const client = new SofieClient()

			await client.rest.playlists.reset('playlist0')

			expect(fetchMock.mock.lastCall?.[0]).toBe(
				'http://localhost:3000/api/v1.0/playlists/playlist0/reset-playlist'
			)
			fetchMock.mockRestore()
		})

		it('disconnects the connection', () => {
			const { client, connection } = Fixture.client()

			client.disconnect()

			expect(connection.disconnect).toHaveBeenCalledTimes(1)
		})
	})

	describe('watch', () => {
		it('calls the listener once per tick, with the value before', async () => {
			const { client } = Fixture.client()
			const listener = vi.fn()
			client.watch((c) => c.studios.all().map((studio) => studio.name), listener)

			client.studios.apply({ type: 'upsert', entity: Fixture.studio({ name: 'A' }) })
			client.studios.apply({ type: 'upsert', entity: Fixture.studio({ name: 'B' }) })
			await Fixture.settle()

			expect(listener).toHaveBeenCalledTimes(1)
			expect(listener).toHaveBeenCalledWith(['B'], [])
		})

		it('stops calling after unsubscribing', async () => {
			const { client } = Fixture.client()
			const listener = vi.fn()
			const stop = client.watch((c) => c.studios.all().length, listener)

			stop()
			client.studios.apply({ type: 'upsert', entity: Fixture.studio() })
			await Fixture.settle()

			expect(listener).not.toHaveBeenCalled()
		})
	})

	describe('snapshot', () => {
		it('starts from the snapshot without connecting', async () => {
			const { client } = Fixture.client()
			Fixture.fillEverything(client)

			const { client: copy, connection } = Fixture.client({ snapshot: client.toJSON() })
			const ready = vi.fn()
			copy.on('clientReady', ready)
			await Fixture.settle()

			expect(copy.toJSON()).toEqual(client.toJSON())
			expect(connection.connect).not.toHaveBeenCalled()
			expect(ready).toHaveBeenCalledWith(copy)
		})
	})

	describe('take', () => {
		it('takes in the active playlist from the part on air', async () => {
			const { client } = Fixture.client()
			Fixture.fill(client, {
				playlist: { activationStatus: 'activated', currentPartInstanceId: 'part0Instance' },
			})
			const take = vi.spyOn(client.rest.playlists, 'take').mockResolvedValue()

			await client.take()

			expect(take).toHaveBeenCalledWith('playlist0', 'part0Instance')
		})

		it('fails when no playlist is active', async () => {
			const { client } = Fixture.client()

			await expect(client.take()).rejects.toThrow(new SofieActionError('No playlist is active'))
		})
	})
})
