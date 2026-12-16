import { describe, it, expect } from 'vitest'
import { EntityType, PartEntity } from '#client-sdk/contracts/entities.js'
import { Snapshot } from '#client-sdk/mappers/legacy/snapshot.js'
import { Fixture } from '../harness/fixtures.js'

describe('Snapshot', () => {
	it('lists entries in the order they were added', () => {
		const snapshot = new Snapshot()
		snapshot.add(EntityType.PART, Fixture.part({ id: 'a' }), { segmentId: 'segment0' })
		snapshot.add(EntityType.PART, Fixture.part({ id: 'b' }), { segmentId: 'segment0' })

		expect([...snapshot.all()].map((entry) => entry.entity.id)).toEqual(['a', 'b'])
	})

	describe('merge', () => {
		it('combines the fields of an entity that both snapshots hold', () => {
			const first = new Snapshot()
			first.add(EntityType.PART, Fixture.part({ name: 'First', timing: { expectedDurationMs: 1000 } }), { a: 1 })
			const second = new Snapshot()
			second.add(EntityType.PART, Fixture.part({ name: undefined, timing: { projectedEndTime: 5 } }), { b: 2 })

			first.merge(second)

			const [entry] = [...first.all()]
			expect(entry.entity).toMatchObject({
				name: 'First',
				timing: { expectedDurationMs: 1000, projectedEndTime: 5 },
			})
			expect(entry.parent).toEqual({ a: 1, b: 2 })
		})

		it('adds entities only the other snapshot holds', () => {
			const first = new Snapshot()
			const second = new Snapshot()
			second.add(EntityType.PART, Fixture.part(), {})

			first.merge(second)

			expect([...first.all()]).toHaveLength(1)
		})
	})

	describe('enrichFrom', () => {
		it('adds fields to an entity found by id', () => {
			const snapshot = new Snapshot()
			snapshot.add(EntityType.PART, Fixture.part(), {})
			const enricher = new Snapshot()
			enricher.enrich(EntityType.PART, 'part0', { timing: { projectedEndTime: 10 } })

			snapshot.enrichFrom(enricher)

			expect([...snapshot.all()][0].entity).toMatchObject({ name: 'Part', timing: { projectedEndTime: 10 } })
		})

		it('drops an enrichment when no topic created the entity', () => {
			const snapshot = new Snapshot()
			const enricher = new Snapshot()
			enricher.enrich(EntityType.PART, 'missing', { name: 'Ghost' })

			snapshot.enrichFrom(enricher)

			expect([...snapshot.all()]).toHaveLength(0)
		})

		it('adds fields to every entity that matches', () => {
			const snapshot = new Snapshot()
			snapshot.add(EntityType.PART, Fixture.part({ id: 'a', name: 'x' }), {})
			snapshot.add(EntityType.PART, Fixture.part({ id: 'b', name: 'y' }), {})
			const enricher = new Snapshot()
			enricher.enrichWhere(EntityType.PART, (entity) => entity.name === 'y', { autoNext: true })

			snapshot.enrichFrom(enricher)

			const [a, b] = [...snapshot.all()].map((entry) => entry.entity as PartEntity)
			expect(a.autoNext).toBeUndefined()
			expect(b.autoNext).toBe(true)
		})
	})

	describe('changedSince', () => {
		it('skips the same entity object', () => {
			const entity = Fixture.part()
			const previous = new Snapshot()
			previous.add(EntityType.PART, entity, {})
			const next = new Snapshot()
			next.add(EntityType.PART, entity, {})

			expect(next.changedSince(previous)).toEqual([])
		})

		it('compares a new object by value', () => {
			const previous = new Snapshot()
			previous.add(EntityType.PART, Fixture.part({ timing: { projectedEndTime: 1 }, autoNext: undefined }), {})
			const same = new Snapshot()
			same.add(EntityType.PART, Fixture.part({ timing: { projectedEndTime: 1 } }), {})
			const changed = new Snapshot()
			changed.add(EntityType.PART, Fixture.part({ timing: { projectedEndTime: 2 } }), {})

			expect(same.changedSince(previous)).toEqual([])
			expect(changed.changedSince(previous)).toHaveLength(1)
		})

		it('compares arrays by value', () => {
			const previous = new Snapshot()
			previous.add(EntityType.PART, Fixture.part({ additionalProperties: { list: [1, 2] } }), {})
			const same = new Snapshot()
			same.add(EntityType.PART, Fixture.part({ additionalProperties: { list: [1, 2] } }), {})
			const changed = new Snapshot()
			changed.add(EntityType.PART, Fixture.part({ additionalProperties: { list: [1, 3] } }), {})

			expect(same.changedSince(previous)).toEqual([])
			expect(changed.changedSince(previous)).toHaveLength(1)
		})

		it('lists new entities', () => {
			const next = new Snapshot()
			next.add(EntityType.PART, Fixture.part(), {})

			expect(next.changedSince(new Snapshot())).toHaveLength(1)
		})
	})

	it('missingFrom lists the entities the next snapshot dropped', () => {
		const previous = new Snapshot()
		previous.add(EntityType.PART, Fixture.part({ id: 'kept' }), {})
		previous.add(EntityType.PART, Fixture.part({ id: 'gone' }), { segmentId: 'segment0' })
		const next = new Snapshot()
		next.add(EntityType.PART, Fixture.part({ id: 'kept' }), {})

		expect(previous.missingFrom(next)).toEqual([
			{ type: EntityType.PART, entity: Fixture.part({ id: 'gone' }), parent: { segmentId: 'segment0' } },
		])
	})
})
