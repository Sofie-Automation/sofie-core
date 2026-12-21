import { describe, it, expect } from 'vitest'
import { EntityType } from '#client-sdk/contracts/entities.js'
import { Snapshot } from '#client-sdk/mappers/legacy/snapshot.js'

describe('Snapshot', () => {
	describe('enrichFrom', () => {
		it('drops an enrichment when no topic created the entity', () => {
			const snapshot = new Snapshot()
			const enricher = new Snapshot()
			enricher.enrich(EntityType.PLAYLIST, 'missing', { name: 'Ghost' })

			snapshot.enrichFrom(enricher)

			expect([...snapshot.all()]).toHaveLength(0)
		})
	})
})
