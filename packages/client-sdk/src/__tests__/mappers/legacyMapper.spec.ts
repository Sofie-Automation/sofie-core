import { describe, it, expect, vi } from 'vitest'
import { NotificationSeverity, PackageStatus } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType } from '#client-sdk/contracts/entities.js'
import { Fixture } from '../harness/fixtures.js'

describe('LegacyMapper', () => {
	describe('listening', () => {
		it('listens to the topics of a type while it has listeners', () => {
			const { mapper, connection } = Fixture.mapper()

			const stop = mapper.on(EntityType.PART, () => undefined)
			expect([...connection.listened].sort()).toEqual(['activePlaylist', 'resolvedPlaylist'])

			stop()
			expect(connection.listened.size).toBe(0)
		})

		it('keeps a topic another type still needs', () => {
			const { mapper, connection } = Fixture.mapper()
			mapper.on(EntityType.PIECE, () => undefined)

			mapper.on(EntityType.AB_SESSION, () => undefined)()

			expect(connection.listened.has('activePieces')).toBe(true)
		})
	})

	describe('upserts and removes', () => {
		it('marks the first message of a topic as sync, and later ones not', () => {
			const { mapper, connection } = Fixture.mapper()
			const parts = vi.fn()
			mapper.on(EntityType.PART, parts)

			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())
			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent({ name: 'Renamed', rundowns: [] }))

			expect(parts.mock.calls).toEqual([
				[{ type: 'upsert', entity: Fixture.part(), sync: true }],
				[{ type: 'remove', id: 'part0', segmentId: 'segment0', sync: false }],
			])
		})

		it('sends nothing for a message that changes nothing', () => {
			const { mapper, connection } = Fixture.mapper()
			const parts = vi.fn()
			mapper.on(EntityType.PART, parts)
			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())

			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())

			expect(parts).toHaveBeenCalledTimes(1)
		})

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

		it('replays what other types already brought to the first listener of a type, as sync', () => {
			const { mapper, connection } = Fixture.mapper()
			mapper.on(EntityType.PLAYLIST, () => undefined)
			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())

			const parts = vi.fn()
			mapper.on(EntityType.PART, parts)

			expect(parts).toHaveBeenCalledWith({ type: 'upsert', entity: Fixture.part(), sync: true })
		})

		it('removes the entities of a topic that stops, as a sync change', () => {
			const { mapper, connection } = Fixture.mapper()
			mapper.on(EntityType.STUDIO, () => undefined)
			const stopPlaylists = mapper.on(EntityType.PLAYLIST, () => undefined)
			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())

			stopPlaylists()
			const parts = vi.fn()
			mapper.on(EntityType.PART, parts)

			// The part came only from resolvedPlaylist, which stopped: listening again starts from a new first message.
			expect(parts).not.toHaveBeenCalled()
		})
	})

	describe('resolved playlist', () => {
		it('drops it once activePlaylist says no playlist is active', () => {
			const { mapper, connection } = Fixture.mapper()
			const parts = vi.fn()
			mapper.on(EntityType.PART, parts)
			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())
			connection.deliver('activePlaylist', Fixture.activePlaylistEvent())

			connection.deliver('activePlaylist', Fixture.activePlaylistEvent({ id: null }))

			// The part still exists in Sofie: it only left the active playlist.
			expect(parts).toHaveBeenLastCalledWith({ type: 'remove', id: 'part0', segmentId: 'segment0', sync: true })
		})

		it('sends the switch to another playlist as sync, but changes to the playlists as usual', () => {
			const { mapper, connection } = Fixture.mapper()
			const playlists = vi.fn()
			const parts = vi.fn()
			mapper.on(EntityType.PLAYLIST, playlists)
			mapper.on(EntityType.PART, parts)
			connection.deliver('studio', {
				event: 'studio',
				id: 'studio0',
				name: 'Studio',
				playlists: [
					{ id: 'playlist0', externalId: 'a', name: 'A', activationStatus: 'activated' },
					{ id: 'playlist1', externalId: 'b', name: 'B', activationStatus: 'deactivated' },
				],
			} as never)
			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())
			parts.mockClear()
			playlists.mockClear()

			const other = Fixture.resolvedPlaylistEvent({ id: 'playlist1', externalId: 'b', name: 'B' })
			other.rundowns[0].id = 'rundown1'
			other.rundowns[0].segments[0].id = 'segment1'
			other.rundowns[0].segments[0].parts[0].id = 'part1'
			connection.deliver('resolvedPlaylist', other)

			expect(parts.mock.calls).toEqual([
				[{ type: 'upsert', entity: expect.objectContaining({ id: 'part1' }), sync: true }],
				[{ type: 'remove', id: 'part0', segmentId: 'segment0', sync: true }],
			])
			expect(playlists).toHaveBeenCalledWith({
				type: 'upsert',
				entity: expect.objectContaining({ id: 'playlist1', activationStatus: 'activated' }),
				sync: false,
			})
		})

		it('sends the adLibs of a newly active playlist as sync', () => {
			const { mapper, connection } = Fixture.mapper()
			const adLibs = vi.fn()
			mapper.on(EntityType.AD_LIB, adLibs)
			connection.deliver('adLibs', {
				event: 'adLibs',
				rundownPlaylistId: 'playlist0',
				adLibs: [],
				globalAdLibs: [{ id: 'a' }],
			} as never)

			connection.deliver('adLibs', {
				event: 'adLibs',
				rundownPlaylistId: 'playlist1',
				adLibs: [],
				globalAdLibs: [{ id: 'b' }],
			} as never)

			expect(adLibs.mock.calls.slice(1)).toEqual([
				[{ type: 'upsert', entity: expect.objectContaining({ id: 'b' }), sync: true }],
				[{ type: 'remove', id: 'a', parent: { type: EntityType.PLAYLIST, id: 'playlist0' }, sync: true }],
			])
		})

		it('still sends changes within the same playlist as usual', () => {
			const { mapper, connection } = Fixture.mapper()
			const adLibs = vi.fn()
			mapper.on(EntityType.AD_LIB, adLibs)
			const message = (ids: string[]) =>
				({
					event: 'adLibs',
					rundownPlaylistId: 'playlist0',
					adLibs: [],
					globalAdLibs: ids.map((id) => ({ id })),
				}) as never
			connection.deliver('adLibs', message(['a']))

			connection.deliver('adLibs', message(['b']))

			expect(adLibs.mock.calls.slice(1).map(([event]) => event.sync)).toEqual([false, false])
		})

		it('keeps a newly active playlist that arrives before activePlaylist names it', () => {
			const { mapper, connection } = Fixture.mapper()
			const parts = vi.fn()
			mapper.on(EntityType.PART, parts)
			connection.deliver('activePlaylist', Fixture.activePlaylistEvent({ id: null }))

			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())
			connection.deliver('activePlaylist', Fixture.activePlaylistEvent())

			expect(parts).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'remove' }))
		})
	})

	describe('topics', () => {
		it('maps the resolved playlist level by level', () => {
			const { mapper, connection } = Fixture.mapper()
			const events = new Map<EntityType, unknown[]>()
			for (const type of [
				EntityType.PLAYLIST,
				EntityType.RUNDOWN,
				EntityType.SEGMENT,
				EntityType.PIECE,
				EntityType.SOURCE_LAYER,
				EntityType.OUTPUT_LAYER,
				EntityType.T_TIMER,
			]) {
				mapper.on(type, (event) => events.set(type, [...(events.get(type) ?? []), event]))
			}

			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())

			const entity = (type: EntityType) => (events.get(type)?.[0] as { entity: unknown }).entity
			expect(entity(EntityType.PLAYLIST)).toEqual(
				Fixture.playlist({
					activationStatus: 'activated',
					timing: {
						mode: 'forward-time',
						startedPlayback: undefined,
						expectedDurationMs: undefined,
						expectedEnd: undefined,
					},
				})
			)
			expect(entity(EntityType.RUNDOWN)).toEqual(Fixture.rundown())
			expect(entity(EntityType.SEGMENT)).toEqual(Fixture.segment())
			expect(entity(EntityType.PIECE)).toEqual(Fixture.piece({ id: 'part0:piece0' }))
			expect(entity(EntityType.SOURCE_LAYER)).toEqual(Fixture.sourceLayer())
			expect(entity(EntityType.OUTPUT_LAYER)).toEqual(Fixture.outputLayer())
			expect(entity(EntityType.T_TIMER)).toEqual(Fixture.tTimer())
		})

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

		it('adds the active playlist status and the countdowns of the part on air', () => {
			const { mapper, connection } = Fixture.mapper()
			const playlists = vi.fn()
			const parts = vi.fn()
			mapper.on(EntityType.PLAYLIST, playlists)
			mapper.on(EntityType.PART, parts)
			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())
			const remaining = { paused: false, zeroTime: 2000 }

			connection.deliver(
				'activePlaylist',
				Fixture.activePlaylistEvent({
					timing: { timingMode: 'duration', expectedDurationMs: 60000 },
					currentPart: {
						id: 'part0',
						timing: { expectedDurationMs: 1000, remaining, freezeCountdown: null },
					},
				})
			)

			expect(playlists).toHaveBeenLastCalledWith(
				expect.objectContaining({
					entity: expect.objectContaining({ timing: expect.objectContaining({ mode: 'duration' }) }),
				})
			)
			// The expected duration comes from resolvedPlaylist, for every part
			expect(parts.mock.lastCall?.[0].entity.timing).toEqual({
				startMs: 0,
				durationMs: 0,
				remaining,
				freezeCountdown: null,
			})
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

		it('adds nothing from the current segment: segments and resolvedPlaylist send its timing', () => {
			const { mapper, connection } = Fixture.mapper()
			const segments = vi.fn()
			const parts = vi.fn()
			mapper.on(EntityType.SEGMENT, segments)
			mapper.on(EntityType.PART, parts)
			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())

			connection.deliver(
				'activePlaylist',
				Fixture.activePlaylistEvent({
					currentSegment: {
						id: 'segment0',
						timing: { expectedDurationMs: 5000, countdownType: 'part_countdown', projectedEndTime: 9000 },
						parts: [{ id: 'part0', timing: { expectedDurationMs: 4000 } }],
					},
				})
			)

			expect(segments.mock.lastCall?.[0].entity.timing).toEqual({})
			expect(parts.mock.lastCall?.[0].entity.timing).toEqual({ startMs: 0, durationMs: 0 })
		})

		it('adds the segment timing and timers from the segments topic', () => {
			const { mapper, connection } = Fixture.mapper()
			const segments = vi.fn()
			mapper.on(EntityType.SEGMENT, segments)
			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())
			const remaining = { paused: false, zeroTime: 9000 }

			connection.deliver('segments', {
				event: 'segments',
				rundownPlaylistId: 'playlist0',
				segments: [{ id: 'segment0', timing: { expectedDurationMs: 3000, playedOut: null, remaining } }],
			} as never)

			expect(segments.mock.lastCall?.[0].entity.timing).toEqual({
				expectedDurationMs: 3000,
				playedOut: null,
				remaining,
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

		it('marks the pieces on air and lists their AB sessions', () => {
			const { mapper, connection } = Fixture.mapper()
			const pieces = vi.fn()
			const sessions = vi.fn()
			mapper.on(EntityType.PIECE, pieces)
			mapper.on(EntityType.AB_SESSION, sessions)
			connection.deliver('resolvedPlaylist', Fixture.resolvedPlaylistEvent())
			const session = { poolName: 'pool', sessionName: 'session', playerId: 1 }

			connection.deliver('activePieces', {
				event: 'activePieces',
				rundownPlaylistId: 'playlist0',
				activePieces: [{ id: 'pieceInstance0', abSessions: [session] }],
			} as never)

			expect(pieces.mock.lastCall?.[0].entity).toEqual(
				Fixture.piece({ id: 'part0:piece0', isActive: true, abSessions: [session] })
			)
			expect(sessions.mock.lastCall?.[0].entity).toEqual(Fixture.abSession())
		})

		it('keeps a piece that spans parts as a separate piece in each part, and marks the copy on air', () => {
			const { mapper, connection } = Fixture.mapper()
			const pieces = vi.fn()
			mapper.on(EntityType.PIECE, pieces)
			const event = Fixture.resolvedPlaylistEvent()
			const segment = event.rundowns[0].segments[0]
			const [part0] = segment.parts
			segment.parts = [
				part0,
				{ ...part0, id: 'part1', pieces: [{ ...part0.pieces[0], instanceId: 'pieceInstance1' }] },
			]

			connection.deliver('resolvedPlaylist', event)
			connection.deliver('activePieces', {
				event: 'activePieces',
				rundownPlaylistId: 'playlist0',
				activePieces: [{ id: 'pieceInstance1' }],
			} as never)

			const latest = new Map(pieces.mock.calls.map(([{ entity }]) => [entity.id, entity]))
			expect([...latest.values()]).toEqual([
				Fixture.piece({ id: 'part0:piece0' }),
				Fixture.piece({ id: 'part1:piece0', partId: 'part1', instanceId: 'pieceInstance1', isActive: true }),
			])
		})

		it('links adLibs to their part, their playlist or their bucket, ordered by their place in the list', () => {
			const { mapper, connection } = Fixture.mapper()
			const adLibs = vi.fn()
			mapper.on(EntityType.AD_LIB, adLibs)

			connection.deliver('adLibs', {
				event: 'adLibs',
				rundownPlaylistId: 'playlist0',
				adLibs: [{ id: 'rundown', segmentId: 'segment0', partId: 'part0' }],
				globalAdLibs: [{ id: 'global' }, { id: 'global1', rank: 5 }],
			} as never)
			connection.deliver('buckets', {
				event: 'buckets',
				buckets: [{ id: 'bucket0', name: 'Bucket', adLibs: [{ id: 'bucket', externalId: 'external' }] }],
			} as never)

			expect(adLibs.mock.calls.map(([event]) => event.entity)).toEqual([
				{ id: 'rundown', order: 0, parent: { type: EntityType.PART, id: 'part0' } },
				{ id: 'global', order: 0, parent: { type: EntityType.PLAYLIST, id: 'playlist0' } },
				{ id: 'global1', rank: 5, order: 1, parent: { type: EntityType.PLAYLIST, id: 'playlist0' } },
				{ id: 'bucket', order: 0, externalId: 'external', parent: { type: EntityType.BUCKET, id: 'bucket0' } },
			])
		})

		it('gives packages an id from their piece and name', () => {
			const { mapper, connection } = Fixture.mapper()
			const packages = vi.fn()
			mapper.on(EntityType.PACKAGE, packages)

			connection.deliver('packages', {
				event: 'packages',
				rundownPlaylistId: 'playlist0',
				packages: [
					{ pieceOrAdLibId: 'piece0', packageName: 'clip', status: PackageStatus.OK, rundownId: 'rundown0' },
					{ pieceOrAdLibId: 'piece0', status: PackageStatus.OK, rundownId: 'rundown0' },
				],
			} as never)

			expect(packages.mock.calls.map(([event]) => event.entity.id)).toEqual(['piece0:clip', 'piece0:'])
			expect(packages.mock.calls[0][0].entity).toEqual(Fixture.package())
		})

		it('gives notifications their _id as id', () => {
			const { mapper, connection } = Fixture.mapper()
			const notifications = vi.fn()
			mapper.on(EntityType.NOTIFICATION, notifications)

			connection.deliver('notifications', {
				event: 'notifications',
				activeNotifications: [{ _id: 'n1', severity: NotificationSeverity.ERROR }],
			} as never)

			expect(notifications.mock.calls[0][0].entity).toEqual({ _id: 'n1', id: 'n1', severity: 'error' })
		})

		it('ignores the topics of the active playlist while none is active', () => {
			const { mapper, connection } = Fixture.mapper()
			const adLibs = vi.fn()
			mapper.on(EntityType.AD_LIB, adLibs)

			connection.deliver('adLibs', {
				event: 'adLibs',
				rundownPlaylistId: null,
				adLibs: [],
				globalAdLibs: [{ id: 'global' }],
			} as never)

			expect(adLibs).not.toHaveBeenCalled()
		})
	})
})
