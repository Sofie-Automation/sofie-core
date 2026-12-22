import { describe, it, expect, vi } from 'vitest'
import { NotificationTargetType } from '@sofie-automation/live-status-gateway-api/dist'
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

	describe('listener options', () => {
		const watching = (client: SofieClient) => (client as unknown as { watching: Map<string, unknown> }).watching

		it('removes the listener once the signal aborts', () => {
			const { client, connection } = Fixture.client()
			const controller = new AbortController()
			const connected = vi.fn()
			client.on('connected', connected, { signal: controller.signal })

			controller.abort()
			connection.deliver('connected')

			expect(connected).not.toHaveBeenCalled()
		})

		it('registers nothing for a signal that is already aborted', () => {
			const { client } = Fixture.client()

			client.on('partTake', () => undefined, { signal: AbortSignal.abort() })

			expect(client.listenerCount('partTake')).toBe(0)
			expect(watching(client).size).toBe(0)
		})

		it('stops watching once the signal of the last listener aborts', () => {
			const { client } = Fixture.client()
			const controller = new AbortController()
			client.on('partTake', () => undefined, { signal: controller.signal })

			controller.abort()

			expect(watching(client).size).toBe(0)
		})

		it('removes a once listener whose signal aborts before it fires', () => {
			const { client, connection } = Fixture.client()
			const controller = new AbortController()
			const connected = vi.fn()
			client.once('connected', connected, { signal: controller.signal })

			controller.abort()
			connection.deliver('connected')

			expect(connected).not.toHaveBeenCalled()
		})

		it('detaches from the signal once the listener is removed, by hand or by firing once', () => {
			const { client, connection } = Fixture.client()
			const controller = new AbortController()
			const removeEventListener = vi.spyOn(controller.signal, 'removeEventListener')
			const connected = vi.fn()
			client.on('connected', connected, { signal: controller.signal })
			client.once('disconnected', () => undefined, { signal: controller.signal })

			client.off('connected', connected)
			connection.deliver('disconnected')

			expect(removeEventListener).toHaveBeenCalledTimes(2)
		})

		it('calls the listener with the context, and off removes only the registration with that context', () => {
			const { client, connection } = Fixture.client()
			const contextA = { name: 'A' }
			const contextB = { name: 'B' }
			const seen: unknown[] = []
			const listener = function (this: unknown) {
				seen.push(this)
			}
			client.on('connected', listener, { context: contextA })
			client.on('connected', listener, { context: contextB })

			client.off('connected', listener, { context: contextA })
			connection.deliver('connected')

			expect(seen).toEqual([contextB])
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
			const unwatch = client.watch((c) => c.studios.all().length, listener)

			unwatch()
			client.studios.apply({ type: 'upsert', entity: Fixture.studio() })
			await Fixture.settle()

			expect(listener).not.toHaveBeenCalled()
		})

		it('stops calling once the signal aborts', async () => {
			const { client } = Fixture.client()
			const controller = new AbortController()
			const listener = vi.fn()
			client.watch((c) => c.studios.all().length, listener, { signal: controller.signal })

			controller.abort()
			client.studios.apply({ type: 'upsert', entity: Fixture.studio() })
			await Fixture.settle()

			expect(listener).not.toHaveBeenCalled()
		})

		it('starts nothing for a signal that is already aborted', async () => {
			const { client } = Fixture.client()
			const listener = vi.fn()
			client.watch((c) => c.studios.all().length, listener, { signal: AbortSignal.abort() })

			client.studios.apply({ type: 'upsert', entity: Fixture.studio() })
			await Fixture.settle()

			expect(listener).not.toHaveBeenCalled()
		})
	})

	describe('watched events', () => {
		it('emits partTake and partNextChange when the parts move', async () => {
			const { client } = Fixture.client()
			Fixture.fill(client, { playlist: { activationStatus: 'activated' } })
			client.parts.apply({ type: 'upsert', entity: Fixture.part({ id: 'part1', rank: 1 }) })
			const take = vi.fn()
			const next = vi.fn()
			client.on('partTake', take)
			client.on('partNextChange', next)

			Fixture.playout(client, [Fixture.livePart(), Fixture.nextPart({ id: 'part1', rank: 1 })])
			await Fixture.settle()

			expect(take).toHaveBeenCalledWith(client.parts.get('part0'), undefined)
			expect(next).toHaveBeenCalledWith(client.parts.get('part1'), undefined)
		})

		it('emits partTake again when the same part is retaken', async () => {
			const { client } = Fixture.client()
			Fixture.fill(client, { playlist: { activationStatus: 'activated' }, part: { state: 'current' } })
			const take = vi.fn()
			client.on('partTake', take)

			Fixture.playout(client, [Fixture.livePart({ instanceId: 'part0Retaken' })])
			await Fixture.settle()

			expect(take).toHaveBeenCalledTimes(1)
		})

		it('emits segmentChange and rundownChange when the live part moves into another one', async () => {
			const { client } = Fixture.client()
			Fixture.fill(client, { playlist: { activationStatus: 'activated' }, part: { state: 'current' } })
			client.rundowns.apply({ type: 'upsert', entity: Fixture.rundown({ id: 'rundown1', rank: 1 }) })
			client.segments.apply({
				type: 'upsert',
				entity: Fixture.segment({ id: 'segment1', rundownId: 'rundown1' }),
			})
			client.parts.apply({ type: 'upsert', entity: Fixture.part({ id: 'part1', segmentId: 'segment1' }) })
			const segmentChange = vi.fn()
			const rundownChange = vi.fn()
			client.on('segmentChange', segmentChange)
			client.on('rundownChange', rundownChange)

			Fixture.playout(client, [Fixture.part(), Fixture.livePart({ id: 'part1', segmentId: 'segment1' })])
			await Fixture.settle()

			expect(segmentChange).toHaveBeenCalledWith(client.segments.get('segment1'), client.segments.get('segment0'))
			expect(rundownChange).toHaveBeenCalledWith(client.rundowns.get('rundown1'), client.rundowns.get('rundown0'))
		})

		it('emits nothing while the first data fills the client', async () => {
			const { client } = Fixture.client()
			const events = vi.fn()
			for (const event of ['partTake', 'partNextChange', 'segmentChange', 'rundownChange'] as const) {
				client.on(event, events)
			}

			Fixture.fill(client, { playlist: { activationStatus: 'activated' }, part: { state: 'current' } })
			client.parts.apply({ type: 'upsert', entity: Fixture.nextPart({ id: 'part1', rank: 1 }), sync: true })
			await Fixture.settle()

			expect(events).not.toHaveBeenCalled()
		})

		it('emits a take after the fill, from the part live before it', async () => {
			const { client } = Fixture.client()
			const take = vi.fn()
			client.on('partTake', take)
			Fixture.fill(client, { playlist: { activationStatus: 'activated' }, part: { state: 'current' } })
			client.parts.apply({ type: 'upsert', entity: Fixture.part({ id: 'part1', rank: 1 }), sync: true })

			Fixture.playout(client, [Fixture.part(), Fixture.livePart({ id: 'part1', rank: 1 })])
			await Fixture.settle()

			expect(take).toHaveBeenCalledTimes(1)
			expect(take).toHaveBeenCalledWith(client.parts.get('part1'), client.parts.get('part0'))
		})

		it('emits a watched event to a once listener, then stops watching', async () => {
			const { client } = Fixture.client()
			Fixture.fill(client, { playlist: { activationStatus: 'activated' } })
			const take = vi.fn()
			client.once('partTake', take)

			Fixture.playout(client, [Fixture.livePart()])
			await Fixture.settle()
			Fixture.playout(client, [Fixture.livePart({ instanceId: 'part0Retaken' })])
			await Fixture.settle()

			expect(take).toHaveBeenCalledTimes(1)
			expect((client as unknown as { watching: Map<string, unknown> }).watching.size).toBe(0)
		})

		it('stops watching once all listeners are removed at once', () => {
			const { client } = Fixture.client()
			client.addListener('partTake', () => undefined)
			client.on('segmentChange', () => undefined)

			client.removeAllListeners()

			expect((client as unknown as { watching: Map<string, unknown> }).watching.size).toBe(0)
		})

		it('stops watching after the last listener is removed', async () => {
			const { client } = Fixture.client()
			Fixture.fill(client, { playlist: { activationStatus: 'activated' } })
			const take = vi.fn()
			client.on('partTake', take)
			client.off('partTake', take)

			client.parts.apply({ type: 'upsert', entity: Fixture.livePart() })
			await Fixture.settle()

			expect(take).not.toHaveBeenCalled()
		})
	})

	describe('toJSON', () => {
		it('writes the roots, and the notifications no structure contains', () => {
			const { client } = Fixture.client()
			client.studios.apply({ type: 'upsert', entity: Fixture.studio() })
			client.buckets.apply({ type: 'upsert', entity: Fixture.bucket() })
			Fixture.fill(client)
			client.notifications.apply({ type: 'upsert', entity: Fixture.notification() })
			client.notifications.apply({
				type: 'upsert',
				entity: Fixture.notification({
					id: 'orphan',
					relatedTo: { type: NotificationTargetType.RUNDOWN, studioId: 'studio0', rundownId: 'gone' },
				}),
			})

			const json = JSON.parse(JSON.stringify(client))

			expect(json.studios).toMatchObject([{ id: 'studio0' }])
			expect(json.buckets).toMatchObject([{ id: 'bucket0', adLibs: [] }])
			expect(json.playlists).toMatchObject([{ id: 'playlist0', notifications: [{ id: 'notification0' }] }])
			expect(json.notifications).toMatchObject([{ id: 'orphan' }])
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
