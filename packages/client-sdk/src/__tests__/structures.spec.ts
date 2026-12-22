import { describe, it, expect, expectTypeOf, beforeEach, vi } from 'vitest'
import { reaction } from 'mobx'
import { NotificationDisplayTarget, NotificationTargetType } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType, type NotificationEntity } from '#client-sdk/contracts/entities.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'
import type { SofieClient } from '#client-sdk/client/index.js'
import type { NotificationJSON } from '#client-sdk/structures/notification.js'
import type { TimerState } from '#client-sdk/structures/timing/timer.js'
import { Fixture } from './harness/fixtures.js'
import { Studio } from '#client-sdk/structures/studio.js'
import { Bucket } from '#client-sdk/structures/bucket.js'
import { Playlist } from '#client-sdk/structures/playlist.js'
import { Rundown } from '#client-sdk/structures/rundown.js'
import { Segment } from '#client-sdk/structures/segment.js'
import { Part } from '#client-sdk/structures/part.js'
import { Piece, type PieceJSON } from '#client-sdk/structures/piece.js'
import { SourceLayer } from '#client-sdk/structures/sourceLayer.js'
import { OutputLayer } from '#client-sdk/structures/outputLayer.js'
import { TTimer } from '#client-sdk/structures/tTimer.js'
import { AdLib, type BucketAdLib, type RundownAdLib } from '#client-sdk/structures/adLib.js'
import { Package } from '#client-sdk/structures/package.js'
import { AbSession } from '#client-sdk/structures/abSession.js'
import { Notification } from '#client-sdk/structures/notification.js'

vi.mock('#client-sdk/connection/lsgConnection.js', async () => vi.importActual('./harness/fakeConnection'))

describe('structures', () => {
	describe('getters', () => {
		it('links every level to the levels above', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const piece = client.pieces.get('piece0')

			expect(piece?.part?.id).toBe('part0')
			expect(piece?.segment?.id).toBe('segment0')
			expect(piece?.rundown?.id).toBe('rundown0')
			expect(piece?.playlist?.id).toBe('playlist0')
		})

		it('lists the parts of a playlist in show order', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.rundowns.apply({ type: 'upsert', entity: Fixture.rundown({ id: 'rundown1', rank: -1 }) })
			client.segments.apply({
				type: 'upsert',
				entity: Fixture.segment({ id: 'segment1', rundownId: 'rundown1' }),
			})
			client.parts.apply({ type: 'upsert', entity: Fixture.part({ id: 'b', segmentId: 'segment1', rank: 2 }) })
			client.parts.apply({ type: 'upsert', entity: Fixture.part({ id: 'a', segmentId: 'segment1', rank: 1 }) })

			const playlist = client.playlists.get('playlist0')
			expect(playlist?.parts.map((part) => part.id)).toEqual(['a', 'b', 'part0'])
			expect(playlist?.segments.map((segment) => segment.id)).toEqual(['segment1', 'segment0'])
		})

		it('finds the live and next part, segment and rundown', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			Fixture.playout(client, [Fixture.livePart(), Fixture.nextPart({ id: 'part1', rank: 1 })])
			const playlist = client.playlists.get('playlist0')

			expect(playlist?.currentPart?.id).toBe('part0')
			expect(playlist?.nextPart?.id).toBe('part1')
			expect(playlist?.currentSegment?.id).toBe('segment0')
			expect(playlist?.nextRundown?.id).toBe('rundown0')
			expect(client.segments.get('segment0')?.isLive).toBe(true)
			expect(client.rundowns.get('rundown0')?.isNext).toBe(true)
		})

		it('tells whether parts and segments are playable', () => {
			const { client } = Fixture.client()
			Fixture.fill(client, { part: { floated: true } })

			expect(client.parts.get('part0')?.isPlayable).toBe(false)
			expect(client.segments.get('segment0')?.isPlayable).toBe(false)

			client.parts.apply({ type: 'upsert', entity: Fixture.part({ id: 'part1' }) })
			expect(client.segments.get('segment0')?.isPlayable).toBe(true)
		})

		it('recognises the AdLib testing segment', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.segments.apply({
				type: 'upsert',
				entity: Fixture.segment({ id: 'testing', externalId: '__adlib-testing__' }),
			})

			expect(client.segments.get('testing')?.isAdLibTesting).toBe(true)
			expect(client.segments.get('segment0')?.isAdLibTesting).toBe(false)
		})

		it('tells whether a t-timer runs or is paused', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer({ state: { paused: true, duration: 1 } }) })
			const timer = client.tTimers.get('playlist0:1')

			expect(timer?.isPaused).toBe(true)
			expect(timer?.isRunning).toBe(false)
		})

		it('reads the playlist timers as timers', () => {
			const { client } = Fixture.client()
			Fixture.fill(client, {
				playlist: {
					timing: {
						mode: 'duration',
						remainingDuration: { paused: true, duration: 3000 },
						estimatedEnd: null,
					},
				},
			})
			const timing = client.playlists.get('playlist0')?.timing

			expect(timing?.remainingDuration?.value).toBe(3000)
			expect(timing?.estimatedEnd).toBeNull()
			expect(timing?.timeInHand).toBeNull()
		})

		it('reads the segment timers as timers', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.segments.apply({
				type: 'upsert',
				entity: Fixture.segment({
					timing: { budgetDurationMs: 0, remaining: { paused: true, duration: 4000 } },
				}),
			})
			const timing = client.segments.get('segment0')?.timing

			expect(timing?.remaining?.value).toBe(4000)
			expect(timing?.playedOut).toBeNull()
		})

		it('reads the part timing as one object, with its timers as timers', () => {
			const { client } = Fixture.client()
			Fixture.fill(client, {
				part: {
					timing: { startMs: 0, durationMs: 0, remaining: { paused: true, duration: 2000 } },
					rundownTiming: {
						expectedDurationMs: 5000,
						displayDurationMs: 5000,
						isInQuickLoop: false,
						countsTowardsTiming: true,
						played: { paused: true, duration: -1000 },
					},
				},
			})
			const timing = client.parts.get('part0')?.timing

			expect(timing).toMatchObject({ expectedDurationMs: 5000, countsTowardsTiming: true, countdown: null })
			expect(timing?.played?.value).toBe(-1000)
			expect(timing?.remaining?.value).toBe(2000)
			expect(timing?.freezeCountdown).toBeNull()
		})

		it('reads the piece timers as timers', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.pieces.apply({
				type: 'upsert',
				entity: Fixture.piece({
					timing: {
						startMs: 1000,
						countdown: null,
						played: { paused: true, duration: -2000 },
						remaining: { paused: true, duration: 1000 },
					},
				}),
			})
			const timing = client.pieces.get('piece0')?.timing

			expect(timing?.startMs).toBe(1000)
			expect(timing?.countdown).toBeNull()
			expect(timing?.played?.value).toBe(-2000)
			expect(timing?.remaining?.value).toBe(1000)
		})

		it('links a piece on air to its AB sessions, and back', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const session = { poolName: 'pool', sessionName: 'session', playerId: 1 }
			client.pieces.apply({ type: 'upsert', entity: Fixture.piece({ isActive: true, abSessions: [session] }) })
			client.abSessions.apply({ type: 'upsert', entity: Fixture.abSession() })

			expect(client.pieces.get('piece0')?.sessions.map((found) => found.id)).toEqual(['pool:session'])
			expect(client.abSessions.get('pool:session')?.pieces.map((piece) => piece.id)).toEqual(['piece0'])
		})

		it('finds what a notification is about', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.notifications.apply({
				type: 'upsert',
				entity: Fixture.notification({
					relatedTo: { type: NotificationTargetType.PART_INSTANCE, partInstanceId: 'part0Instance' },
				}),
			})

			expect(client.notifications.get('notification0')?.target).toBe(client.parts.get('part0'))
		})

		it('finds the segment or part of a segment note', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const target = { studioId: 'studio0', rundownId: 'rundown0', segmentId: 'segment0' }
			client.notifications.apply({
				type: 'upsert',
				entity: Fixture.notification({ relatedTo: { type: NotificationTargetType.SEGMENT, ...target } }),
			})
			client.notifications.apply({
				type: 'upsert',
				entity: Fixture.notification({
					id: 'notification1',
					relatedTo: { type: NotificationTargetType.PART, ...target, partId: 'part0' },
				}),
			})

			expect(client.notifications.get('notification0')?.target).toBe(client.segments.get('segment0'))
			expect(client.notifications.get('notification1')?.target).toBe(client.parts.get('part0'))
		})

		it('lists the notifications of each structure, alone and with its children', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const inRundown = { studioId: 'studio0', rundownId: 'rundown0' }
			const targets: Record<string, NotificationEntity['relatedTo']> = {
				playlist: { type: NotificationTargetType.PLAYLIST, studioId: 'studio0', playlistId: 'playlist0' },
				rundown: { type: NotificationTargetType.RUNDOWN, ...inRundown },
				segment: { type: NotificationTargetType.SEGMENT, ...inRundown, segmentId: 'segment0' },
				part: { type: NotificationTargetType.PART, ...inRundown, segmentId: 'segment0', partId: 'part0' },
				partInstance: {
					type: NotificationTargetType.PART_INSTANCE,
					...inRundown,
					partInstanceId: 'part0Instance',
				},
				pieceInstance: {
					type: NotificationTargetType.PIECE_INSTANCE,
					...inRundown,
					partInstanceId: 'part0Instance',
					pieceInstanceId: 'pieceInstance0',
				},
			}
			for (const [id, relatedTo] of Object.entries<NotificationEntity['relatedTo']>(targets)) {
				client.notifications.apply({ type: 'upsert', entity: Fixture.notification({ id, relatedTo }) })
			}
			const own = (structure: { notifications: { id: string }[] } | undefined) =>
				structure?.notifications.map((notification) => notification.id)
			const withChildren = (structure: { notificationsWithChildren: { id: string }[] } | undefined) =>
				structure?.notificationsWithChildren.map((notification) => notification.id)

			expect(own(client.playlists.get('playlist0'))).toEqual(['playlist'])
			expect(own(client.rundowns.get('rundown0'))).toEqual(['rundown'])
			expect(own(client.segments.get('segment0'))).toEqual(['segment'])
			expect(own(client.parts.get('part0'))).toEqual(['part', 'partInstance'])
			expect(own(client.pieces.get('piece0'))).toEqual(['pieceInstance'])

			expect(withChildren(client.playlists.get('playlist0'))).toEqual(Object.keys(targets))
			expect(withChildren(client.rundowns.get('rundown0'))).toEqual(Object.keys(targets).slice(1))
			expect(withChildren(client.segments.get('segment0'))).toEqual(Object.keys(targets).slice(2))
			expect(withChildren(client.parts.get('part0'))).toEqual(Object.keys(targets).slice(3))
		})

		it('reads where a notification is meant to be shown', () => {
			const { client } = Fixture.client()
			const display = [NotificationDisplayTarget.NOTIFICATION_CENTER, NotificationDisplayTarget.SEGMENT_HEADER]
			client.notifications.apply({ type: 'upsert', entity: Fixture.notification({ display }) })

			expect(client.notifications.get('notification0')?.display).toEqual(display)
		})

		it('orders the adLibs of a part as Sofie does, not by when they arrived', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.adLibs.apply({ type: 'upsert', entity: Fixture.adLib({ id: 'second', order: 2 }) })
			client.adLibs.apply({ type: 'upsert', entity: Fixture.adLib({ id: 'first', order: 1 }) })

			expect(client.parts.get('part0')?.adLibs.map((adLib) => adLib.id)).toEqual(['first', 'second'])
		})

		it('finds the piece or adLib of a package', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.packages.apply({ type: 'upsert', entity: Fixture.package() })

			expect(client.packages.get('piece0:clip')?.pieceOrAdLib).toBe(client.pieces.get('piece0'))
			expect(client.pieces.get('piece0')?.packages).toHaveLength(1)
		})

		it('finds the piece of a package that Sofie names by the piece instance', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.packages.apply({
				type: 'upsert',
				entity: Fixture.package({ id: 'pieceInstance0:clip', pieceOrAdLibId: 'pieceInstance0' }),
			})

			expect(client.packages.get('pieceInstance0:clip')?.pieceOrAdLib).toBe(client.pieces.get('piece0'))
			expect(client.pieces.get('piece0')?.packages.map((pkg) => pkg.id)).toEqual(['pieceInstance0:clip'])
		})

		it('lists the source layers of an output layer and the playlists of a studio', () => {
			const { client } = Fixture.client()
			client.studios.apply({ type: 'upsert', entity: Fixture.studio() })
			Fixture.fill(client, { playlist: { studioId: 'studio0' } })
			client.sourceLayers.apply({ type: 'upsert', entity: Fixture.sourceLayer() })
			client.outputLayers.apply({ type: 'upsert', entity: Fixture.outputLayer() })

			expect(client.outputLayers.get('outputLayer0')?.sourceLayers).toEqual([
				client.sourceLayers.get('sourceLayer0'),
			])
			expect(client.studios.get('studio0')?.playlists).toEqual([client.playlists.get('playlist0')])
			expect(client.playlists.get('playlist0')?.studio).toBe(client.studios.get('studio0'))
		})
	})

	describe('toJSON', () => {
		it('types the JSON with the ids and timer states', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const json = Fixture.require(client.playlists.get('playlist0')).toJSON().rundowns[0].segments[0].parts[0]
				.pieces[0]

			expectTypeOf(json).toEqualTypeOf<PieceJSON>()
			expectTypeOf(json.partId).toEqualTypeOf<string>()
			expectTypeOf(json.timing.countdown).toEqualTypeOf<TimerState | null>()
			expectTypeOf(json.notifications).toEqualTypeOf<NotificationJSON[]>()
			expect(json).toMatchObject({ partId: 'part0', notifications: [] })
		})

		it('nests the structures it contains and keeps the rest as ids', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.notifications.apply({ type: 'upsert', entity: Fixture.notification() })

			const json = JSON.parse(JSON.stringify(client.playlists.get('playlist0')))
			const piece = json.rundowns[0].segments[0].parts[0].pieces[0]

			expect(json).not.toHaveProperty('client')
			expect(json.rundowns[0]).toMatchObject({ id: 'rundown0', playlistId: 'playlist0' })
			expect(piece).toMatchObject({ id: 'piece0', partId: 'part0', sourceLayerId: 'sourceLayer0' })
			expect(piece).not.toHaveProperty('sourceLayer')
			expect(json.notifications).toMatchObject([{ id: 'notification0' }])
		})
	})

	describe('entityOf', () => {
		it('turns the JSON of every structure back into what loads the same structure', () => {
			const { client } = Fixture.client()
			Fixture.fillEverything(client)

			const { client: copy } = Fixture.client()
			const load = <S extends { toJSON(): J }, J, E>(
				from: { all(): S[] },
				to: { apply(event: { type: 'upsert'; entity: E }): void },
				entityOf: (json: J) => E
			) => {
				for (const structure of from.all()) to.apply({ type: 'upsert', entity: entityOf(structure.toJSON()) })
			}
			load(client.studios, copy.studios, Studio.entityOf)
			load(client.buckets, copy.buckets, Bucket.entityOf)
			load(client.playlists, copy.playlists, Playlist.entityOf)
			load(client.rundowns, copy.rundowns, Rundown.entityOf)
			load(client.segments, copy.segments, Segment.entityOf)
			load(client.parts, copy.parts, Part.entityOf)
			load(client.pieces, copy.pieces, Piece.entityOf)
			load(client.sourceLayers, copy.sourceLayers, SourceLayer.entityOf)
			load(client.outputLayers, copy.outputLayers, OutputLayer.entityOf)
			load(client.tTimers, copy.tTimers, TTimer.entityOf)
			load(client.adLibs, copy.adLibs, AdLib.entityOf)
			load(client.packages, copy.packages, Package.entityOf)
			load(client.abSessions, copy.abSessions, AbSession.entityOf)
			load(client.notifications, copy.notifications, Notification.entityOf)

			expect(copy.toJSON()).toEqual(client.toJSON())
			expect(client.parts.get('part0')?.toJSON().timing.countdown).toEqual({
				paused: true,
				duration: 1000,
				pauseTime: null,
				resumesAt: null,
			})
		})
	})

	describe('observable fields', () => {
		it('lets a reaction see a field change', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const part = client.parts.get('part0')
			const names: string[] = []
			const stop = reaction(
				() => part?.name,
				(name) => names.push(name ?? '')
			)

			client.parts.apply({ type: 'upsert', entity: Fixture.part({ name: 'Renamed' }) })
			stop()

			expect(names).toEqual(['Renamed'])
		})

		it('gives update events an old copy that stays as it was', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const update = vi.fn()
			client.on('partUpdate', update)

			client.parts.apply({ type: 'upsert', entity: Fixture.part({ name: 'Renamed' }) })
			client.parts.apply({ type: 'upsert', entity: Fixture.part({ name: 'Again' }) })

			expect(update.mock.calls[0][0].name).toBe('Part')
			expect(update.mock.calls[0][1].name).toBe('Again')
		})

		it('gives the old copy of an update event the notifications of its structure', () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			client.notifications.apply({
				type: 'upsert',
				entity: Fixture.notification({
					relatedTo: { type: NotificationTargetType.PART_INSTANCE, partInstanceId: 'part0Instance' },
				}),
			})
			const update = vi.fn()
			client.on('partUpdate', update)

			client.parts.apply({ type: 'upsert', entity: Fixture.part({ name: 'Renamed' }) })

			expect(update.mock.calls[0][0].notifications.map((found: { id: string }) => found.id)).toEqual([
				'notification0',
			])
		})
	})

	describe('watch', () => {
		it('calls the listener when the selected value of the structure changes', async () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const listener = vi.fn()
			Fixture.require(client.playlists.get('playlist0')).watch((playlist) => playlist.nextPart?.id, listener)

			Fixture.playout(client, [Fixture.nextPart({ id: 'part1', rank: 1 })])
			await Fixture.settle()

			expect(listener).toHaveBeenCalledTimes(1)
			expect(listener).toHaveBeenCalledWith('part1', undefined)
		})

		it('stops calling after unsubscribing', async () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const listener = vi.fn()
			const unwatch = Fixture.require(client.playlists.get('playlist0')).watch(
				(playlist) => playlist.nextPart?.id,
				listener
			)

			unwatch()
			client.parts.apply({ type: 'upsert', entity: Fixture.nextPart({ id: 'part1', rank: 1 }) })
			await Fixture.settle()

			expect(listener).not.toHaveBeenCalled()
		})

		it('stops by itself once the structure is deleted', async () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const listener = vi.fn()
			const unwatch = Fixture.require(client.playlists.get('playlist0')).watch(
				(playlist) => playlist.parts.length,
				listener
			)

			// Deleting the playlist deletes its parts too, which the selector would otherwise see.
			client.playlists.apply({ type: 'remove', id: 'playlist0' })
			await Fixture.settle()
			unwatch()

			expect(listener).not.toHaveBeenCalled()
		})

		// The selectors below read the studios, so the change stays visible after the playlist is deleted.

		it('stops calling once the signal aborts', async () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const controller = new AbortController()
			const listener = vi.fn()
			Fixture.require(client.playlists.get('playlist0')).watch(() => client.studios.all().length, listener, {
				signal: controller.signal,
			})

			controller.abort()
			client.studios.apply({ type: 'upsert', entity: Fixture.studio({ id: 'studio1' }) })
			await Fixture.settle()

			expect(listener).not.toHaveBeenCalled()
		})

		it('stops by itself once the structure is deleted, also when given a signal', async () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const listener = vi.fn()
			Fixture.require(client.playlists.get('playlist0')).watch(() => client.studios.all().length, listener, {
				signal: new AbortController().signal,
			})

			client.playlists.apply({ type: 'remove', id: 'playlist0' })
			client.studios.apply({ type: 'upsert', entity: Fixture.studio({ id: 'studio1' }) })
			await Fixture.settle()

			expect(listener).not.toHaveBeenCalled()
		})

		it('starts nothing on a structure that is already deleted', async () => {
			const { client } = Fixture.client()
			Fixture.fill(client)
			const playlist = Fixture.require(client.playlists.get('playlist0'))
			client.playlists.apply({ type: 'remove', id: 'playlist0' })
			const listener = vi.fn()

			playlist.watch(() => client.studios.all().length, listener)
			client.studios.apply({ type: 'upsert', entity: Fixture.studio({ id: 'studio1' }) })
			await Fixture.settle()

			expect(listener).not.toHaveBeenCalled()
		})
	})

	describe('actions', () => {
		let client: SofieClient
		let rest: ReturnType<typeof Fixture.mockRest>

		beforeEach(() => {
			client = Fixture.client().client
			rest = Fixture.mockRest(client)
			client.studios.apply({ type: 'upsert', entity: Fixture.studio() })
			Fixture.fill(client, { playlist: { activationStatus: 'activated', currentPartInstanceId: 'live' } })
			client.buckets.apply({ type: 'upsert', entity: Fixture.bucket() })
			client.sourceLayers.apply({ type: 'upsert', entity: Fixture.sourceLayer() })
			client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer() })
		})

		it('runs the playlist actions on the playlist', async () => {
			const playlist = Fixture.require(client.playlists.get('playlist0'))
			const layer = Fixture.require(client.sourceLayers.get('sourceLayer0'))

			await playlist.activateOnAir()
			await playlist.activateRehearsal()
			await playlist.activateAdLibTesting()
			await playlist.deactivate()
			await playlist.take()
			await playlist.moveNextPart(-1)
			await playlist.moveNextSegment(2, { ignoreQuickLoop: true })
			await playlist.reset()
			await playlist.reload()
			await playlist.clearSourceLayers([layer])

			expect(rest.playlists.activate.mock.calls).toEqual([
				['playlist0', false],
				['playlist0', true],
			])
			expect(rest.playlists.activateAdLibTesting).toHaveBeenCalledWith('playlist0', 'rundown0')
			expect(rest.playlists.deactivate).toHaveBeenCalledWith('playlist0')
			expect(rest.playlists.take).toHaveBeenCalledWith('playlist0', 'live')
			expect(rest.playlists.moveNextPart).toHaveBeenCalledWith('playlist0', -1)
			expect(rest.playlists.moveNextSegment).toHaveBeenCalledWith('playlist0', 2, true)
			expect(rest.playlists.reset).toHaveBeenCalledWith('playlist0')
			expect(rest.playlists.reload).toHaveBeenCalledWith('playlist0')
			expect(rest.playlists.clearSourceLayers).toHaveBeenCalledWith('playlist0', ['sourceLayer0'])
		})

		it('runs the rundown actions through its first playable segment', async () => {
			client.segments.apply({
				type: 'upsert',
				entity: Fixture.segment({ id: 'testing', externalId: '__adlib-testing__', rank: -2 }),
			})
			client.parts.apply({ type: 'upsert', entity: Fixture.part({ id: 'testingPart', segmentId: 'testing' }) })
			client.segments.apply({ type: 'upsert', entity: Fixture.segment({ id: 'empty', rank: -1 }) })
			const rundown = Fixture.require(client.rundowns.get('rundown0'))

			await rundown.activateAdLibTesting()
			await rundown.setAsNext()
			await rundown.take()

			expect(rest.playlists.activateAdLibTesting).toHaveBeenCalledWith('playlist0', 'rundown0')
			expect(rest.playlists.setNextSegment.mock.calls).toEqual([
				['playlist0', 'segment0'],
				['playlist0', 'segment0'],
			])
			expect(rest.playlists.take).toHaveBeenCalledWith('playlist0', 'live')
		})

		it('fails a rundown action when no segment is playable', async () => {
			client.parts.apply({ type: 'upsert', entity: Fixture.part({ invalid: true }) })

			await expect(Fixture.require(client.rundowns.get('rundown0')).take()).rejects.toThrow(SofieActionError)
		})

		it('runs the segment actions', async () => {
			const segment = Fixture.require(client.segments.get('segment0'))

			await segment.setAsNext()
			await segment.queueAsNext()
			await segment.take()

			expect(rest.playlists.setNextSegment).toHaveBeenCalledTimes(2)
			expect(rest.playlists.queueNextSegment).toHaveBeenCalledWith('playlist0', 'segment0')
			expect(rest.playlists.take).toHaveBeenCalledWith('playlist0', 'live')
		})

		it('sets a part as next before taking it, unless it already is', async () => {
			await Fixture.require(client.parts.get('part0')).take()
			expect(rest.playlists.setNextPart).toHaveBeenCalledWith('playlist0', 'part0')

			client.parts.apply({ type: 'upsert', entity: Fixture.nextPart() })
			await Fixture.require(client.parts.get('part0')).take()
			expect(rest.playlists.setNextPart).toHaveBeenCalledTimes(1)
			expect(rest.playlists.take).toHaveBeenCalledTimes(2)
		})

		it('fails an action whose playlist is unknown', async () => {
			const part = Fixture.require(client.parts.get('part0'))
			client.playlists.clear()

			await expect(part.setAsNext()).rejects.toThrow(new SofieActionError('Playlist unknown for Part part0'))
		})

		it('runs the studio actions', async () => {
			const studio = Fixture.require(client.studios.get('studio0'))

			await studio.switchRouteSet('routeSet0', true)
			await studio.reloadBaseline()
			await studio.upgradeBlueprint()

			expect(rest.studios.switchRouteSet).toHaveBeenCalledWith('studio0', 'routeSet0', true)
			expect(rest.studios.reloadBaseline).toHaveBeenCalledWith('studio0')
			expect(rest.studios.upgradeBlueprint).toHaveBeenCalledWith('studio0')
		})

		it('runs the bucket actions', async () => {
			const bucket = Fixture.require(client.buckets.get('bucket0'))
			const adLib = { externalId: 'x', showStyleBaseId: 'style', name: 'X', payloadType: 'json' }

			await bucket.importAdLib(adLib)
			await bucket.deleteAdLibs()
			await bucket.delete()

			expect(rest.buckets.importAdLib).toHaveBeenCalledWith('bucket0', adLib)
			expect(rest.buckets.deleteAdLibs).toHaveBeenCalledWith('bucket0')
			expect(rest.buckets.delete).toHaveBeenCalledWith('bucket0')
		})

		it('executes each kind of adLib in its playlist', async () => {
			client.adLibs.apply({ type: 'upsert', entity: Fixture.adLib({ id: 'rundown' }) })
			client.adLibs.apply({
				type: 'upsert',
				entity: Fixture.adLib({ id: 'global', parent: { type: EntityType.PLAYLIST, id: 'playlist0' } }),
			})
			client.adLibs.apply({
				type: 'upsert',
				entity: Fixture.adLib({
					id: 'bucket',
					externalId: 'external',
					parent: { type: EntityType.BUCKET, id: 'bucket0' },
				}),
			})

			await (client.adLibs.get('rundown') as RundownAdLib).execute({ actionType: 'variant', options: { a: 1 } })
			await Fixture.require(client.adLibs.get('global')).execute()
			await Fixture.require(client.adLibs.get('bucket')).execute({ actionType: 'variant' })
			await (client.adLibs.get('bucket') as BucketAdLib).delete()

			expect(rest.playlists.executeAdLib.mock.calls).toEqual([
				['playlist0', 'rundown', 'variant', { a: 1 }],
				['playlist0', 'global', undefined, undefined],
			])
			expect(rest.playlists.executeBucketAdLib).toHaveBeenCalledWith(
				'playlist0',
				'bucket0',
				'external',
				'variant'
			)
			expect(rest.buckets.deleteAdLib).toHaveBeenCalledWith('bucket0', 'external')
		})

		it('fails a bucket adLib action without an external id', async () => {
			client.adLibs.apply({
				type: 'upsert',
				entity: Fixture.adLib({ id: 'bucket', parent: { type: EntityType.BUCKET, id: 'bucket0' } }),
			})

			await expect((client.adLibs.get('bucket') as BucketAdLib).delete()).rejects.toThrow(SofieActionError)
		})

		it('runs the source layer actions', async () => {
			const layer = Fixture.require(client.sourceLayers.get('sourceLayer0'))

			await layer.clear()
			await layer.recallSticky()

			expect(rest.playlists.clearSourceLayers).toHaveBeenCalledWith('playlist0', ['sourceLayer0'])
			expect(rest.sourceLayers.recallSticky).toHaveBeenCalledWith('playlist0', 'sourceLayer0')
		})

		it('runs the t-timer actions', async () => {
			const timer = Fixture.require(client.tTimers.get('playlist0:1'))

			await timer.countdown(60000, { stopAtZero: true })
			await timer.freeRun({ startPaused: true })
			await timer.pause()
			await timer.resume()
			await timer.restart()
			await timer.setProjectedTime(1000, { paused: true })
			await timer.setProjectedDuration(2000)
			await timer.setAnchorPart(Fixture.require(client.parts.get('part0')))
			await timer.clearProjection()

			expect(rest.tTimers.countdown).toHaveBeenCalledWith('playlist0', 1, 60000, true, undefined)
			expect(rest.tTimers.freeRun).toHaveBeenCalledWith('playlist0', 1, true)
			expect(rest.tTimers.pause).toHaveBeenCalledWith('playlist0', 1)
			expect(rest.tTimers.resume).toHaveBeenCalledWith('playlist0', 1)
			expect(rest.tTimers.restart).toHaveBeenCalledWith('playlist0', 1)
			expect(rest.tTimers.setProjectedTime).toHaveBeenCalledWith('playlist0', 1, 1000, true)
			expect(rest.tTimers.setProjectedDuration).toHaveBeenCalledWith('playlist0', 1, 2000, undefined)
			expect(rest.tTimers.setAnchorPart).toHaveBeenCalledWith('playlist0', 1, 'part0')
			expect(rest.tTimers.clearProjection).toHaveBeenCalledWith('playlist0', 1)
		})
	})
})
