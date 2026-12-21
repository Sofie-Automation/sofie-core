import { vi, type Mock } from 'vitest'
import {
	PlaylistActivationStatus,
	ResolvedPlaylistTimingType,
	type ActivePlaylistEvent,
	type ResolvedPlaylistEvent,
} from '@sofie-automation/live-status-gateway-api/dist'
import { SofieClient } from '#client-sdk/client/index.js'
import { PlaylistEntity, StudioEntity } from '#client-sdk/contracts/entities.js'
import type { SofieClientOptions } from '#client-sdk/handlers/types.js'
import { LegacyLSGHandler } from '#client-sdk/handlers/legacyLsgHandler.js'
import { LegacyMapper } from '#client-sdk/mappers/legacy/legacyMapper.js'
import type { LiveStatusGatewayClient as RealConnection } from '#client-sdk/connection/lsgConnection.js'
import { LiveStatusGatewayClient as FakeConnection } from './fakeConnection.js'

/** Any of the type's fields, with values the spec doesn't need to spell out in full. */
type Loose<T> = { [K in keyof T]?: unknown }

/**
 * Minimal entities and LSG messages for specs.
 * Every default links to the defaults of the level above: playlist0 is in studio0.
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
		const { playlists, studios } = client.rest
		for (const group of [playlists, studios]) {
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

	static studio(fields: Loose<StudioEntity> = {}): StudioEntity {
		return { id: 'studio0', name: 'Studio', ...fields } as StudioEntity
	}

	/** Puts playlist0 in the client, without events. */
	static fill(client: SofieClient, fields: { playlist?: Loose<PlaylistEntity> } = {}): void {
		client.playlists.apply({ type: 'upsert', entity: Fixture.playlist(fields.playlist), sync: true })
	}

	/** Puts one of every structure in the client, without events: a studio and its active playlist. */
	static fillEverything(client: SofieClient): void {
		client.studios.apply({ type: 'upsert', entity: Fixture.studio(), sync: true })
		Fixture.fill(client, {
			playlist: { activationStatus: PlaylistActivationStatus.ACTIVATED, studioId: 'studio0' },
		})
	}

	/** A resolvedPlaylist message, with no rundowns and t-timers. */
	static resolvedPlaylistEvent(fields: Loose<ResolvedPlaylistEvent> = {}): ResolvedPlaylistEvent {
		return {
			event: 'resolvedPlaylist',
			id: 'playlist0',
			externalId: 'playlistExternal0',
			name: 'Playlist',
			activationStatus: PlaylistActivationStatus.ACTIVATED,
			timing: { type: ResolvedPlaylistTimingType.FORWARD, expectedDurationMs: null },
			tTimers: [],
			rundowns: [],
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
