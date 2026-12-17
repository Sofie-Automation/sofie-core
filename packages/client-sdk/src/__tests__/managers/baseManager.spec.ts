import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { EntityType } from '#client-sdk/contracts/entities.js'
import { BucketAdLib, GlobalAdLib, RundownAdLib } from '#client-sdk/structures/adLib.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'
import { autorun } from 'mobx'
import { Fixture } from '../harness/fixtures.js'

vi.mock('#client-sdk/connection/lsgConnection.js', async () => vi.importActual('../harness/fakeConnection'))

describe('BaseManager', () => {
	describe('parents before children', () => {
		it('holds back a child until its parent arrives', () => {
			const { client } = Fixture.client()
			client.segments.apply({ type: 'upsert', entity: Fixture.segment() })

			expect(client.segments.get('segment0')).toBeUndefined()

			client.playlists.apply({ type: 'upsert', entity: Fixture.playlist() })
			client.rundowns.apply({ type: 'upsert', entity: Fixture.rundown() })

			expect(client.segments.get('segment0')?.rundown?.playlist?.id).toBe('playlist0')
		})

		it('releases held back children in cascade', () => {
			const { client } = Fixture.client()
			client.parts.apply({ type: 'upsert', entity: Fixture.part() })
			client.segments.apply({ type: 'upsert', entity: Fixture.segment() })
			client.rundowns.apply({ type: 'upsert', entity: Fixture.rundown() })
			client.playlists.apply({ type: 'upsert', entity: Fixture.playlist() })

			expect(client.parts.get('part0')?.playlist?.id).toBe('playlist0')
		})

		it('removes children with their parent, held back ones included', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.parts.apply({ type: 'upsert', entity: Fixture.part({ id: 'held', segmentId: 'missing' }) })

			client.rundowns.apply({ type: 'remove', id: 'rundown0' })

			expect(client.segments.all()).toEqual([])
			expect(client.parts.all()).toEqual([])
			expect(client.pieces.all()).toEqual([])
			expect(client.playlists.get('playlist0')).toBeDefined()
		})

		it('drops a held back entity that is removed before its parent arrives', () => {
			const { client } = Fixture.client()
			client.rundowns.apply({ type: 'upsert', entity: Fixture.rundown() })
			client.rundowns.apply({ type: 'remove', id: 'rundown0' })
			client.playlists.apply({ type: 'upsert', entity: Fixture.playlist() })

			expect(client.rundowns.all()).toEqual([])
		})

		it('holds back an entity, and its children, when it moves to a parent that is not cached', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)

			client.segments.apply({ type: 'upsert', entity: Fixture.segment({ rundownId: 'rundown1' }) })

			expect(client.segments.get('segment0')).toBeUndefined()
			expect(client.parts.get('part0')).toBeUndefined()

			client.rundowns.apply({ type: 'upsert', entity: Fixture.rundown({ id: 'rundown1' }) })

			expect(client.segments.get('segment0')?.rundown?.id).toBe('rundown1')
			expect(client.parts.get('part0')).toBeDefined()
			expect(client.pieces.get('piece0')).toBeDefined()
		})

		it('lists children sorted by rank', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.segments.apply({ type: 'upsert', entity: Fixture.segment({ id: 'first', rank: -1 }) })

			expect(client.rundowns.get('rundown0')?.segments.map((segment) => segment.id)).toEqual([
				'first',
				'segment0',
			])
		})
	})

	describe('events', () => {
		it('emits create, update with the old copy, and delete', () => {
			const { client } = Fixture.client()
			// Names as they were when each event fired: the structure itself changes later.
			const create = vi.fn((studio: { name: string }) => studio.name)
			const update = vi.fn()
			const remove = vi.fn()
			client.on('studioCreate', create)
			client.on('studioUpdate', update)
			client.on('studioDelete', remove)

			client.studios.apply({ type: 'upsert', entity: Fixture.studio() })
			client.studios.apply({ type: 'upsert', entity: Fixture.studio({ name: 'Renamed' }) })
			client.studios.apply({ type: 'remove', id: 'studio0' })

			expect(create).toHaveReturnedWith('Studio')
			const [old, current] = update.mock.calls[0]
			expect(old.name).toBe('Studio')
			expect(current.name).toBe('Renamed')
			expect(current).toBe(client.studios.get('studio0') ?? current)
			expect(remove).toHaveBeenCalledTimes(1)
		})

		it('skips an upsert that changes nothing', () => {
			const { client } = Fixture.client()
			const update = vi.fn()
			client.on('studioUpdate', update)

			client.studios.apply({ type: 'upsert', entity: Fixture.studio() })
			const studio = client.studios.get('studio0')
			client.studios.apply({ type: 'upsert', entity: Fixture.studio() })

			expect(update).not.toHaveBeenCalled()
			expect(client.studios.get('studio0')).toBe(studio)
		})

		it('emits nothing for sync upserts, but still updates the cache', () => {
			const { client } = Fixture.client()
			const create = vi.fn()
			const activate = vi.fn()
			client.on('playlistCreate', create)
			client.on('playlistActivate', activate)

			client.playlists.apply({
				type: 'upsert',
				entity: Fixture.playlist({ activationStatus: 'activated' }),
				sync: true,
			})

			expect(client.playlists.active?.id).toBe('playlist0')
			expect(create).not.toHaveBeenCalled()
			expect(activate).not.toHaveBeenCalled()
		})

		it('keeps a sync upsert silent through the children it releases', () => {
			const { client } = Fixture.client()
			const create = vi.fn()
			client.on('rundownCreate', create)
			client.rundowns.apply({ type: 'upsert', entity: Fixture.rundown() })

			client.playlists.apply({ type: 'upsert', entity: Fixture.playlist(), sync: true })

			expect(client.rundowns.get('rundown0')).toBeDefined()
			expect(create).not.toHaveBeenCalled()
		})

		it('keeps a held back sync entity silent when a normal upsert releases it', () => {
			const { client } = Fixture.client()
			const rundownCreate = vi.fn()
			const playlistCreate = vi.fn()
			client.on('rundownCreate', rundownCreate)
			client.on('playlistCreate', playlistCreate)
			client.rundowns.apply({ type: 'upsert', entity: Fixture.rundown(), sync: true })

			client.playlists.apply({ type: 'upsert', entity: Fixture.playlist() })

			expect(client.rundowns.get('rundown0')).toBeDefined()
			expect(playlistCreate).toHaveBeenCalledTimes(1)
			expect(rundownCreate).not.toHaveBeenCalled()
		})

		it('emits create for a held back normal entity when its parent arrives', () => {
			const { client } = Fixture.client()
			const create = vi.fn()
			client.on('rundownCreate', create)
			client.rundowns.apply({ type: 'upsert', entity: Fixture.rundown() })

			client.playlists.apply({ type: 'upsert', entity: Fixture.playlist() })

			expect(create).toHaveBeenCalledTimes(1)
		})

		it('clears silently', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const remove = vi.fn()
			client.on('partDelete', remove)

			client.playlists.clear()

			expect(client.parts.all()).toEqual([])
			expect(remove).not.toHaveBeenCalled()
		})

		it('keeps the silence per client', () => {
			const { client } = Fixture.client()
			const other = Fixture.client().client
			const create = vi.fn()
			other.on('studioCreate', create)

			client.studios.apply({ type: 'upsert', entity: Fixture.studio(), sync: true })
			other.studios.apply({ type: 'upsert', entity: Fixture.studio() })

			expect(create).toHaveBeenCalledTimes(1)
			expect(client._silenced).toBe(0)
		})
	})

	it('builds the adLib class that matches its parent', () => {
		const { client } = Fixture.client()
		Fixture.fill(client)
		client.buckets.apply({ type: 'upsert', entity: Fixture.bucket() })
		client.adLibs.apply({ type: 'upsert', entity: Fixture.adLib({ id: 'rundown' }) })
		client.adLibs.apply({
			type: 'upsert',
			entity: Fixture.adLib({ id: 'global', parent: { type: EntityType.PLAYLIST, id: 'playlist0' } }),
		})
		client.adLibs.apply({
			type: 'upsert',
			entity: Fixture.adLib({ id: 'bucket', parent: { type: EntityType.BUCKET, id: 'bucket0' } }),
		})

		expect(client.adLibs.get('rundown')).toBeInstanceOf(RundownAdLib)
		expect(client.adLibs.get('global')).toBeInstanceOf(GlobalAdLib)
		expect(client.adLibs.get('bucket')).toBeInstanceOf(BucketAdLib)
		expect(client.parts.get('part0')?.adLibs.map((adLib) => adLib.id)).toEqual(['rundown'])
		expect(client.playlists.get('playlist0')?.globalAdLibs.map((adLib) => adLib.id)).toEqual(['global'])
		expect(client.buckets.get('bucket0')?.adLibs.map((adLib) => adLib.id)).toEqual(['bucket'])
	})

	describe('bucket create', () => {
		it('resolves with the bucket once the LSG sends it', async () => {
			const { client } = Fixture.client()
			const create = vi.spyOn(client.rest.buckets, 'create').mockResolvedValue('bucket0')

			const created = client.buckets.create('Bucket', { id: 'studio0' } as never)
			await Promise.resolve()
			client.buckets.apply({ type: 'upsert', entity: Fixture.bucket() })

			await expect(created).resolves.toBe(client.buckets.get('bucket0'))
			expect(create).toHaveBeenCalledWith('studio0', 'Bucket')
		})

		it('fails when the bucket does not arrive in time', async () => {
			vi.useFakeTimers({ toNotFake: ['queueMicrotask', 'nextTick'] })
			try {
				const { client } = Fixture.client()
				vi.spyOn(client.rest.buckets, 'create').mockResolvedValue('bucket0')

				const created = client.buckets.create('Bucket', { id: 'studio0' } as never).catch((e: unknown) => e)
				await Fixture.settle()
				vi.advanceTimersByTime(10000)

				expect(await created).toBeInstanceOf(SofieActionError)
			} finally {
				vi.useRealTimers()
			}
		})
	})
})

describe('access-driven tracking', () => {
	beforeEach(() => vi.useFakeTimers({ toNotFake: ['queueMicrotask', 'nextTick'] }))
	afterEach(() => vi.useRealTimers())

	it('listens to a type, and its ancestors, while a reaction reads it', async () => {
		const { client, connection } = Fixture.client({ track: [], untrackDelayMs: 100 })
		expect(connection.listened.size).toBe(0)

		const stop = autorun(() => client.parts.all())
		await Promise.resolve()

		// The topics of parts and of their ancestors: playlists, rundowns and segments.
		expect([...connection.listened].sort()).toEqual(['activePlaylist', 'resolvedPlaylist', 'segments', 'studio'])

		stop()
		vi.advanceTimersByTime(99)
		expect(connection.listened.size).toBe(4)
		vi.advanceTimersByTime(1)
		expect(connection.listened.size).toBe(0)
	})

	it('keeps listening when read again within the delay', async () => {
		const { client, connection } = Fixture.client({ track: [], untrackDelayMs: 100 })

		autorun(() => client.notifications.all())()
		vi.advanceTimersByTime(50)
		const stop = autorun(() => client.notifications.all())
		await Promise.resolve()
		vi.advanceTimersByTime(100)

		expect([...connection.listened]).toEqual(['notifications'])
		stop()
	})

	it('drops a type that is no longer tracked, silently', async () => {
		const { client, connection } = Fixture.client({ track: [], untrackDelayMs: 0 })
		const remove = vi.fn()
		client.on('notificationDelete', remove)

		const stop = autorun(() => client.notifications.all())
		await Promise.resolve()
		connection.deliver('notifications', {
			event: 'notifications',
			activeNotifications: [Fixture.notification()],
		} as never)
		expect(client.notifications.all()).toHaveLength(1)

		stop()
		vi.advanceTimersByTime(0)

		expect(client.notifications.all()).toEqual([])
		expect(remove).not.toHaveBeenCalled()
	})

	it('tracks the listed types from the start', () => {
		const { connection } = Fixture.client({ track: [EntityType.BUCKET] })

		expect([...connection.listened]).toEqual(['buckets'])
	})
})
