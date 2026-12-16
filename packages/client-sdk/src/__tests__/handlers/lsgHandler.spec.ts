import { describe, it, expect, vi } from 'vitest'
import { EntityType } from '#client-sdk/contracts/entities.js'
import { GranularSource, type GranularEvents } from '#client-sdk/contracts/granularSource.js'
import { LSGHandler } from '#client-sdk/handlers/lsgHandler.js'
import { Fixture } from '../harness/fixtures.js'

vi.mock('#client-sdk/connection/lsgConnection.js', async () => vi.importActual('../harness/fakeConnection'))

/** A granular source the spec feeds by hand, counting the listeners of every type. */
class TestSource extends GranularSource {
	public readonly listeners = new Map<EntityType, number>()

	send<K extends EntityType>(type: K, ...event: GranularEvents[K]): void {
		this.emit(type, ...event)
	}

	override on<K extends EntityType>(type: K, listener: (...args: GranularEvents[K]) => void) {
		this.listeners.set(type, (this.listeners.get(type) ?? 0) + 1)
		const stop = super.on(type, listener)
		return () => {
			this.listeners.set(type, (this.listeners.get(type) ?? 0) - 1)
			stop()
		}
	}

	/** The types with at least one listener. */
	get listened(): EntityType[] {
		return [...this.listeners].filter(([, count]) => count > 0).map(([type]) => type)
	}
}

describe('LSGHandler', () => {
	it('tracks a type together with the types of its ancestors', () => {
		const { client } = Fixture.client({ track: [] })
		const source = new TestSource()
		const handler = new LSGHandler(client, source, [], 0)

		handler.track(EntityType.PART)

		expect(source.listened.sort()).toEqual(
			[EntityType.PLAYLIST, EntityType.RUNDOWN, EntityType.SEGMENT, EntityType.PART].sort()
		)
	})

	it('tracks every parent kind of a type with more than one', () => {
		const { client } = Fixture.client({ track: [] })
		const source = new TestSource()
		const handler = new LSGHandler(client, source, [], 0)

		handler.track(EntityType.AD_LIB)

		expect(source.listened).toEqual(
			expect.arrayContaining([EntityType.PART, EntityType.PLAYLIST, EntityType.BUCKET])
		)
	})

	it('listens once however many callers track a type, until the last one stops', () => {
		const { client } = Fixture.client({ track: [] })
		const source = new TestSource()
		const handler = new LSGHandler(client, source, [], 0)

		const stopA = handler.track(EntityType.STUDIO)
		const stopB = handler.track(EntityType.STUDIO)
		expect(source.listeners.get(EntityType.STUDIO)).toBe(1)

		stopA()
		stopA()
		expect(source.listened).toEqual([EntityType.STUDIO])

		stopB()
		expect(source.listened).toEqual([])
	})

	it('feeds the events into the manager, and drops its entities once untracked', () => {
		const { client } = Fixture.client({ track: [] })
		const source = new TestSource()
		const handler = new LSGHandler(client, source, [], 0)

		const stop = handler.track(EntityType.STUDIO)
		source.send(EntityType.STUDIO, { type: 'upsert', entity: Fixture.studio() })
		expect(client.studios.get('studio0')).toBeDefined()

		stop()
		expect(client.studios.all()).toEqual([])
	})

	it('tracks every type from the start with all', () => {
		const { client } = Fixture.client({ track: [] })
		const source = new TestSource()
		new LSGHandler(client, source, 'all', 0)

		expect(source.listened).toHaveLength(Object.values<string>(EntityType).length)
	})
})
