/**
 * Check that nested {@link IndexSpecifier}s are created in MongoDB as dotted path indexes, with key order preserved.
 */
import { describe, test, expect, afterAll } from 'vitest'
import { randomBytes } from 'crypto'
import type { DBNotificationObj } from '@sofie-automation/corelib/dist/dataModel/Notifications'
import { flattenIndexSpecifier, type IndexSpecifier } from '@sofie-automation/meteor-lib/dist/collections/lib'
import { WrappedAsyncMongoCollection } from '../../collections/implementations/asyncCollection.js'
import { getMongoClient } from '../../collections/mongoConnection.js'
import type { IndexDescriptionInfo } from 'mongodb'

describe('createIndex with nested index specifiers', () => {
	afterAll(async () => {
		// The wrapper opens a module-level client via getMongoClient(); close it so jest can exit cleanly.
		await getMongoClient().close()
	})

	const cases: Array<{ spec: IndexSpecifier<DBNotificationObj>; expected: Array<[string, number]> }> = [
		{
			spec: { relatedTo: { studioId: 1 }, category: 1 },
			expected: [
				['relatedTo.studioId', 1],
				['category', 1],
			],
		},
		{
			spec: { relatedTo: { studioId: 1, playlistId: 1 } },
			expected: [
				['relatedTo.studioId', 1],
				['relatedTo.playlistId', 1],
			],
		},
		{
			spec: { category: -1, relatedTo: { rundownId: 1 } },
			expected: [
				['category', -1],
				['relatedTo.rundownId', 1],
			],
		},
	]

	test.each(cases)('creates $expected', async ({ spec, expected }) => {
		const collection = new WrappedAsyncMongoCollection<DBNotificationObj>(
			`createIndex_${randomBytes(6).toString('hex')}`
		)

		collection.createIndex(spec)

		const expectedName = expected.map(([key, dir]) => `${key}_${dir}`).join('_')
		// createIndex is fire-and-forget, so poll until it lands
		let index: IndexDescriptionInfo | undefined
		const start = Date.now()
		while (!index) {
			if (Date.now() - start > 15000) throw new Error(`Index ${expectedName} was not created`)
			const indexes = await collection.getIndexes().catch(() => [])
			index = indexes.find((i) => i.name === expectedName)
			if (!index) await new Promise((r) => setTimeout(r, 20))
		}

		// Compare as entries so key order is checked too
		expect(Object.entries<unknown>(index.key)).toEqual(expected)
		// setupIndexes matches existing indexes against the flattened registered spec
		expect(index.key).toEqual(flattenIndexSpecifier(spec))
	})
})
