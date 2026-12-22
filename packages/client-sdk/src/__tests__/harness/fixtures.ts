import { vi, type Mock } from 'vitest'
import {
	NotificationDisplayTarget,
	NotificationSeverity,
	NotificationTargetType,
	PackageStatus,
	PlaylistActivationStatus,
	ResolvedPartState,
	ResolvedPlaylistTimingType,
	type ActivePlaylistEvent,
	type ResolvedPlaylistEvent,
} from '@sofie-automation/live-status-gateway-api/dist'
import { SofieClient } from '#client-sdk/client/index.js'
import {
	AbSessionEntity,
	AdLibEntity,
	BucketEntity,
	EntityType,
	NotificationEntity,
	OutputLayerEntity,
	PackageEntity,
	PartEntity,
	PieceEntity,
	PlaylistEntity,
	RundownEntity,
	SegmentEntity,
	SourceLayerEntity,
	StudioEntity,
	TTimerEntity,
} from '#client-sdk/contracts/entities.js'
import type { SofieClientOptions } from '#client-sdk/handlers/types.js'
import { LegacyLSGHandler } from '#client-sdk/handlers/legacyLsgHandler.js'
import { LegacyMapper } from '#client-sdk/mappers/legacy/legacyMapper.js'
import type { LiveStatusGatewayClient as RealConnection } from '#client-sdk/connection/lsgConnection.js'
import { LiveStatusGatewayClient as FakeConnection } from './fakeConnection.js'

/** Any of the type's fields, with values the spec doesn't need to spell out in full. */
type Loose<T> = { [K in keyof T]?: unknown }

/**
 * Minimal entities and LSG messages for specs.
 * Every default links to the defaults of the level above: part0 is in segment0, in rundown0, in playlist0.
 */
export class Fixture {
	static client(options: Partial<SofieClientOptions> = {}): { client: SofieClient; connection: FakeConnection } {
		// No untrack delay by default, so no timer outlives a spec.
		const client = new SofieClient({
			lsgAPI: { url: 'ws://lsg' },
			restAPI: { url: 'http://sofie:3000/api/v1.0' },
			untrackDelayMs: 0,
			...options,
		})
		// The spec replaced the connection module with the fake one.
		const connection = (client as unknown as { connection: FakeConnection }).connection
		return { client, connection }
	}

	/** A client started from the snapshot of the given one, sent through a JSON string as a file or a request would. */
	static snapshotOf(client: SofieClient, options: Partial<SofieClientOptions> = {}): SofieClient {
		return Fixture.client({ snapshot: JSON.parse(JSON.stringify(client)), ...options }).client
	}

	/**
	 * Replaces every REST call of the client with a mock that succeeds, and returns the groups.
	 * Structures only call these, so a spec checks what an action sends without any HTTP.
	 */
	static mockRest(client: SofieClient): {
		[G in keyof SofieClient['rest']]: Record<keyof SofieClient['rest'][G], Mock>
	} {
		const { playlists, studios, buckets, sourceLayers, tTimers } = client.rest
		for (const group of [playlists, studios, buckets, sourceLayers, tTimers]) {
			for (const name of Object.getOwnPropertyNames(Object.getPrototypeOf(group))) {
				if (name !== 'constructor') Object.assign(group, { [name]: vi.fn(async () => undefined) })
			}
		}
		return client.rest as never
	}

	/** The value, failing the spec when it's missing: for structures a spec has just put in the cache. */
	static require<T>(value: T | undefined): T {
		if (value === undefined) throw new Error('Expected a value')
		return value
	}

	/** A legacy mapper on its own, fed by a fake connection. */
	static mapper(): { mapper: LegacyMapper; connection: FakeConnection } {
		const connection = new FakeConnection()
		const mapper = new LegacyMapper(new LegacyLSGHandler(connection as unknown as RealConnection))
		return { mapper, connection }
	}

	/** Lets the watch reactions and the tracking, which run in a microtask, see the changes. */
	static async settle(): Promise<void> {
		await Promise.resolve()
		await Promise.resolve()
	}

	static playlist(fields: Loose<PlaylistEntity> = {}): PlaylistEntity {
		return {
			id: 'playlist0',
			externalId: 'playlistExternal0',
			name: 'Playlist',
			activationStatus: PlaylistActivationStatus.DEACTIVATED,
			...fields,
		} as PlaylistEntity
	}

	static rundown(fields: Loose<RundownEntity> = {}): RundownEntity {
		return {
			id: 'rundown0',
			playlistId: 'playlist0',
			externalId: 'rundownExternal0',
			name: 'Rundown',
			rank: 0,
			...fields,
		} as RundownEntity
	}

	static segment(fields: Loose<SegmentEntity> = {}): SegmentEntity {
		return {
			id: 'segment0',
			rundownId: 'rundown0',
			externalId: 'segmentExternal0',
			identifier: '',
			name: 'Segment',
			rank: 0,
			isHidden: false,
			timing: {},
			...fields,
		} as SegmentEntity
	}

	static part(fields: Loose<PartEntity> = {}): PartEntity {
		return {
			id: 'part0',
			segmentId: 'segment0',
			name: 'Part',
			instanceId: `${(fields.id as string | undefined) ?? 'part0'}Instance`,
			externalId: 'partExternal0',
			rank: 0,
			invalid: false,
			floated: false,
			untimed: false,
			createdByAdLib: false,
			timing: { startMs: 0, durationMs: 0 },
			...fields,
		} as PartEntity
	}

	static livePart(fields: Loose<PartEntity> = {}): PartEntity {
		return Fixture.part({ state: ResolvedPartState.CURRENT, ...fields })
	}

	static nextPart(fields: Loose<PartEntity> = {}): PartEntity {
		return Fixture.part({ state: ResolvedPartState.NEXT, ...fields })
	}

	static piece(fields: Loose<PieceEntity> = {}): PieceEntity {
		return {
			id: 'piece0',
			pieceId: 'piece0',
			partId: 'part0',
			instanceId: 'pieceInstance0',
			externalId: 'pieceExternal0',
			name: 'Piece',
			priority: 0,
			sourceLayerId: 'sourceLayer0',
			outputLayerId: 'outputLayer0',
			createdByAdLib: false,
			invalid: false,
			timing: { startMs: 0 },
			...fields,
		} as PieceEntity
	}

	static sourceLayer(fields: Loose<SourceLayerEntity> = {}): SourceLayerEntity {
		return {
			id: 'sourceLayer0',
			playlistId: 'playlist0',
			name: 'Camera',
			abbreviation: 'CAM',
			isHidden: false,
			type: 0,
			rank: 0,
			...fields,
		} as SourceLayerEntity
	}

	static outputLayer(fields: Loose<OutputLayerEntity> = {}): OutputLayerEntity {
		return {
			id: 'outputLayer0',
			playlistId: 'playlist0',
			name: 'PGM',
			isFlattened: false,
			isPGM: true,
			sourceLayerIds: ['sourceLayer0'],
			...fields,
		} as OutputLayerEntity
	}

	static tTimer(fields: Loose<TTimerEntity> = {}): TTimerEntity {
		return {
			id: 'playlist0:1',
			playlistId: 'playlist0',
			index: 1,
			label: 'Timer',
			configured: true,
			mode: null,
			state: null,
			...fields,
		} as TTimerEntity
	}

	static studio(fields: Loose<StudioEntity> = {}): StudioEntity {
		return { id: 'studio0', name: 'Studio', ...fields } as StudioEntity
	}

	static bucket(fields: Loose<BucketEntity> = {}): BucketEntity {
		return { id: 'bucket0', name: 'Bucket', ...fields } as BucketEntity
	}

	static adLib(fields: Loose<AdLibEntity> = {}): AdLibEntity {
		return {
			id: 'adLib0',
			name: 'AdLib',
			order: 0,
			sourceLayer: 'Camera',
			actionType: [],
			parent: { type: EntityType.PART, id: 'part0' },
			...fields,
		} as AdLibEntity
	}

	static package(fields: Loose<PackageEntity> = {}): PackageEntity {
		return {
			id: 'piece0:clip',
			playlistId: 'playlist0',
			packageName: 'clip',
			status: PackageStatus.OK,
			rundownId: 'rundown0',
			pieceOrAdLibId: 'piece0',
			...fields,
		} as PackageEntity
	}

	static notification(fields: Loose<NotificationEntity> = {}): NotificationEntity {
		return {
			id: 'notification0',
			_id: 'notification0',
			severity: NotificationSeverity.INFO,
			message: 'Hello',
			relatedTo: { type: NotificationTargetType.PLAYLIST, studioId: 'studio0', playlistId: 'playlist0' },
			display: [NotificationDisplayTarget.NOTIFICATION_CENTER],
			created: 0,
			...fields,
		} as NotificationEntity
	}

	static abSession(fields: Loose<AbSessionEntity> = {}): AbSessionEntity {
		return {
			id: 'pool:session',
			playlistId: 'playlist0',
			poolName: 'pool',
			sessionName: 'session',
			playerId: 1,
			...fields,
		} as AbSessionEntity
	}

	/** Puts a whole playlist tree in the client, without events: playlist0 down to piece0. */
	static fill(
		client: SofieClient,
		fields: { playlist?: Loose<PlaylistEntity>; part?: Loose<PartEntity> } = {}
	): void {
		const part = Fixture.part(fields.part)
		client.playlists.apply({
			type: 'upsert',
			entity: Fixture.playlist({ ...Fixture.instanceIdsOf([part]), ...fields.playlist }),
			sync: true,
		})
		client.rundowns.apply({ type: 'upsert', entity: Fixture.rundown(), sync: true })
		client.segments.apply({ type: 'upsert', entity: Fixture.segment(), sync: true })
		client.parts.apply({ type: 'upsert', entity: part, sync: true })
		client.pieces.apply({ type: 'upsert', entity: Fixture.piece(), sync: true })
	}

	/** Puts one of every structure in the client, without events: a studio and a bucket, and the active playlist tree with all its parts. */
	static fillEverything(client: SofieClient): void {
		client.studios.apply({ type: 'upsert', entity: Fixture.studio(), sync: true })
		client.buckets.apply({ type: 'upsert', entity: Fixture.bucket(), sync: true })
		Fixture.fill(client, {
			playlist: {
				activationStatus: PlaylistActivationStatus.ACTIVATED,
				studioId: 'studio0',
				currentPartInstanceId: 'part0Instance',
			},
			part: {
				state: ResolvedPartState.CURRENT,
				rundownTiming: {
					expectedDurationMs: 5000,
					displayDurationMs: 5000,
					isInQuickLoop: false,
					countsTowardsTiming: true,
					countdown: { paused: true, duration: 1000 },
				},
			},
		})
		client.sourceLayers.apply({ type: 'upsert', entity: Fixture.sourceLayer(), sync: true })
		client.outputLayers.apply({ type: 'upsert', entity: Fixture.outputLayer(), sync: true })
		client.tTimers.apply({ type: 'upsert', entity: Fixture.tTimer(), sync: true })
		client.adLibs.apply({ type: 'upsert', entity: Fixture.adLib(), sync: true })
		client.packages.apply({ type: 'upsert', entity: Fixture.package(), sync: true })
		client.abSessions.apply({ type: 'upsert', entity: Fixture.abSession(), sync: true })
		client.notifications.apply({ type: 'upsert', entity: Fixture.notification(), sync: true })
	}

	/** Moves the playout like one resolvedPlaylist message: the parts, then the playlist pointing to the current and next of them. */
	static playout(client: SofieClient, parts: PartEntity[], playlist: Loose<PlaylistEntity> = {}): void {
		for (const part of parts) client.parts.apply({ type: 'upsert', entity: part })
		client.playlists.apply({
			type: 'upsert',
			entity: Fixture.playlist({ activationStatus: 'activated', ...Fixture.instanceIdsOf(parts), ...playlist }),
		})
	}

	/** The playlist's current and next part instance ids, taken from the parts with that state. */
	private static instanceIdsOf(parts: PartEntity[]): Loose<PlaylistEntity> {
		return {
			currentPartInstanceId: parts.find((part) => part.state === ResolvedPartState.CURRENT)?.instanceId ?? null,
			nextPartInstanceId: parts.find((part) => part.state === ResolvedPartState.NEXT)?.instanceId ?? null,
		}
	}

	/** A resolvedPlaylist message: one rundown, segment, part and piece, with a source and output layer. */
	static resolvedPlaylistEvent(fields: Loose<ResolvedPlaylistEvent> = {}): ResolvedPlaylistEvent {
		const { id: _playlistId, ...part } = Fixture.part()
		return {
			event: 'resolvedPlaylist',
			id: 'playlist0',
			externalId: 'playlistExternal0',
			name: 'Playlist',
			activationStatus: PlaylistActivationStatus.ACTIVATED,
			timing: { type: ResolvedPlaylistTimingType.FORWARD, expectedDurationMs: null },
			tTimers: [{ index: 1, label: 'Timer', configured: true, mode: null, state: null }],
			rundowns: [
				{
					id: 'rundown0',
					externalId: 'rundownExternal0',
					name: 'Rundown',
					rank: 0,
					segments: [
						{
							...Fixture.segment(),
							rundownId: undefined,
							sourceLayers: [Fixture.sourceLayer({ playlistId: undefined })],
							outputLayers: [Fixture.outputLayer({ playlistId: undefined })],
							parts: [
								{
									...part,
									id: 'part0',
									segmentId: undefined,
									pieces: [{ ...Fixture.piece(), partId: undefined }],
								},
							],
						},
					],
				},
			],
			...fields,
		} as unknown as ResolvedPlaylistEvent
	}

	/** An activePlaylist message for playlist0, or for no playlist when id is null. */
	static activePlaylistEvent(fields: Loose<ActivePlaylistEvent> = {}): ActivePlaylistEvent {
		return {
			event: 'activePlaylist',
			id: 'playlist0',
			externalId: 'playlistExternal0',
			name: 'Playlist',
			rundownIds: ['rundown0'],
			currentPart: null,
			currentSegment: null,
			nextPart: null,
			timing: { timingMode: 'forward-time' },
			quickLoop: undefined,
			...fields,
		} as unknown as ActivePlaylistEvent
	}
}
