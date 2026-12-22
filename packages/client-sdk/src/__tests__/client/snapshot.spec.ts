import { describe, it, expect, vi } from 'vitest'
import { NotificationTargetType } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType } from '#client-sdk/contracts/entities.js'
import { Fixture } from '../harness/fixtures.js'

vi.mock('#client-sdk/connection/lsgConnection.js', async () => vi.importActual('../harness/fakeConnection'))

describe('snapshot', () => {
	describe('what it keeps', () => {
		it('keeps every structure, through a JSON string', () => {
			const { client } = Fixture.client()
			Fixture.fillEverything(client)

			expect(Fixture.snapshotOf(client).toJSON()).toEqual(client.toJSON())
		})

		it('keeps the state that real LSG messages built', () => {
			const { client, connection } = Fixture.client()
			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())
			connection.deliver('activePlaylist', Fixture.activePlaylistEvent())

			expect(client.parts.get('part0')).toBeDefined()
			expect(Fixture.snapshotOf(client).toJSON()).toEqual(client.toJSON())
		})

		it('keeps a snapshot of a snapshot the same', () => {
			const { client } = Fixture.client()
			Fixture.fillEverything(client)
			const first = Fixture.snapshotOf(client)

			expect(Fixture.snapshotOf(first).toJSON()).toEqual(first.toJSON())
		})

		it('keeps an empty client empty', () => {
			const { client } = Fixture.client()

			expect(Fixture.snapshotOf(client).toJSON()).toEqual({
				studios: [],
				playlists: [],
				buckets: [],
				notifications: [],
			})
		})

		it('keeps the order of the children', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.parts.apply({ type: 'upsert', entity: Fixture.part({ id: 'part2', rank: 2 }), sync: true })
			client.parts.apply({ type: 'upsert', entity: Fixture.part({ id: 'part1', rank: 1 }), sync: true })

			const copy = Fixture.snapshotOf(client)

			expect(copy.segments.get('segment0')?.parts.map((part) => part.id)).toEqual(['part0', 'part1', 'part2'])
		})

		it('keeps the notifications whose target is not cached', () => {
			const { client } = Fixture.client()
			client.notifications.apply({
				type: 'upsert',
				entity: Fixture.notification({
					relatedTo: { type: NotificationTargetType.RUNDOWN, studioId: 'studio0', rundownId: 'gone' },
				}),
				sync: true,
			})

			const notification = Fixture.snapshotOf(client).notifications.get('notification0')

			expect(notification?.targetType).toBe(NotificationTargetType.RUNDOWN)
			expect(notification?.target).toBeUndefined()
		})

		it('keeps the timers counting from the same state', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.tTimers.apply({
				type: 'upsert',
				entity: Fixture.tTimer({ state: { paused: false, zeroTime: 10000, pauseTime: 8000 } }),
				sync: true,
			})

			const timer = Fixture.snapshotOf(client).tTimers.get('playlist0:1')?.state

			expect(timer?.valueAt(4000)).toBe(6000)
			expect(timer?.valueAt(9000)).toBe(2000)
		})
	})

	describe('the loaded client', () => {
		it('links the structures to each other again', () => {
			const { client } = Fixture.client()
			Fixture.fillEverything(client)
			client.adLibs.apply({
				type: 'upsert',
				entity: Fixture.adLib({ id: 'global0', parent: { type: EntityType.PLAYLIST, id: 'playlist0' } }),
				sync: true,
			})
			client.adLibs.apply({
				type: 'upsert',
				entity: Fixture.adLib({ id: 'bucketAdLib0', parent: { type: EntityType.BUCKET, id: 'bucket0' } }),
				sync: true,
			})

			const copy = Fixture.snapshotOf(client)
			const playlist = copy.playlists.get('playlist0')
			const piece = copy.pieces.get('piece0')

			expect(copy.studios.get('studio0')?.playlists).toEqual([playlist])
			expect(playlist?.currentPart).toBe(copy.parts.get('part0'))
			expect(piece?.part?.playlist).toBe(playlist)
			expect(piece?.sourceLayer).toBe(copy.sourceLayers.get('sourceLayer0'))
			expect(piece?.outputLayer).toBe(copy.outputLayers.get('outputLayer0'))
			expect(piece?.packages).toEqual([copy.packages.get('piece0:clip')])
			expect(copy.parts.get('part0')?.adLibs).toEqual([copy.adLibs.get('adLib0')])
			expect(playlist?.globalAdLibs).toEqual([copy.adLibs.get('global0')])
			expect(copy.buckets.get('bucket0')?.adLibs).toEqual([copy.adLibs.get('bucketAdLib0')])
			expect(playlist?.tTimers).toEqual([copy.tTimers.get('playlist0:1')])
			expect(playlist?.abSessions).toEqual([copy.abSessions.get('pool:session')])
			expect(playlist?.notifications).toEqual([copy.notifications.get('notification0')])
		})

		it('emits no create events while loading, then clientReady', async () => {
			const { client } = Fixture.client()
			Fixture.fillEverything(client)
			const { client: copy } = Fixture.client({ snapshot: client.toJSON() })
			const created = vi.fn()
			const ready = vi.fn()
			copy.on('partCreate', created)
			copy.on('playlistCreate', created)
			copy.on('clientReady', ready)
			await Fixture.settle()

			expect(created).not.toHaveBeenCalled()
			expect(ready).toHaveBeenCalledTimes(1)
		})

		it('loads the types outside track while they are observed, again after they were dropped', async () => {
			vi.useFakeTimers({ toNotFake: ['queueMicrotask', 'nextTick'] })
			const { client } = Fixture.client()
			Fixture.fillEverything(client)
			const copy = Fixture.snapshotOf(client, { track: [EntityType.PLAYLIST] })
			expect(copy.parts.all()).toEqual([])

			const unwatch = copy.watch(
				() => copy.parts.all().length,
				() => undefined
			)
			await Fixture.settle()
			expect(copy.parts.get('part0')).toBeDefined()

			unwatch()
			vi.runAllTimers()
			expect(copy.parts.all()).toEqual([])

			const unwatchAgain = copy.watch(
				() => copy.parts.all().length,
				() => undefined
			)
			await Fixture.settle()
			expect(copy.parts.get('part0')).toBeDefined()
			unwatchAgain()
			vi.useRealTimers()
		})

		it('runs actions through the REST API', async () => {
			const { client } = Fixture.client()
			Fixture.fillEverything(client)
			const copy = Fixture.snapshotOf(client)
			const take = vi.spyOn(copy.rest.playlists, 'take').mockResolvedValue()

			await copy.take()

			expect(take).toHaveBeenCalledWith('playlist0', 'part0Instance')
		})
	})
})
