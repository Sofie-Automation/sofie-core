import { describe, expect, vi } from 'vitest'
import { RandomMock } from '../__mocks__/random'
import { MongoMock } from '../__mocks__/mongo'
import { getRandomString } from '@sofie-automation/corelib/dist/lib'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { sleep } from '../lib/lib'
import {
	AdLibPieces,
	Blueprints,
	CoreSystem,
	Evaluations,
	ExternalMessageQueue,
	NrcsIngestDataCache,
	MediaObjects,
	Parts,
	PeripheralDeviceCommands,
	PeripheralDevices,
	Pieces,
	RundownBaselineAdLibPieces,
	RundownBaselineObjs,
	Rundowns,
	Segments,
	ShowStyleBases,
	ShowStyleVariants,
	Snapshots,
	Studios,
	Timeline,
	UserActionsLog,
} from '../collections'
import { DBStudio } from '@sofie-automation/corelib/dist/dataModel/Studio'
import { defaultStudio } from '../__mocks__/defaultCollectionObjects'
import { createMockCollection } from '../collections/implementations/mock'
import { StudioId } from '@sofie-automation/corelib/src/dataModel/Ids'
import { test } from '../__mocks__/helpers/testLifetime'
import { createChildAbort } from '../lib/observerLifetime'

describe('Basic test of test environment', () => {
	test('Meteor Random mock', () => {
		RandomMock.mockIds = ['superRandom']
		expect(tempTestRandom()).toEqual('superRandom')
	})
	test('Verify Mock collections', () => {
		// @ts-ignore
		expect(AdLibPieces._isMock).toBeTruthy()
		// @ts-ignore
		expect(Blueprints._isMock).toBeTruthy()
		// @ts-ignore
		expect(CoreSystem._isMock).toBeTruthy()
		// @ts-ignore
		expect(Evaluations._isMock).toBeTruthy()
		// @ts-ignore
		expect(ExternalMessageQueue._isMock).toBeTruthy()
		// @ts-ignore
		expect(NrcsIngestDataCache._isMock).toBeTruthy()
		// @ts-ignore
		expect(MediaObjects._isMock).toBeTruthy()
		// @ts-ignore
		expect(Parts._isMock).toBeTruthy()
		// @ts-ignore
		expect(PeripheralDeviceCommands._isMock).toBeTruthy()
		// @ts-ignore
		expect(PeripheralDevices._isMock).toBeTruthy()
		// @ts-ignore
		expect(Pieces._isMock).toBeTruthy()
		// @ts-ignore
		expect(RundownBaselineAdLibPieces._isMock).toBeTruthy()
		// @ts-ignore
		expect(RundownBaselineObjs._isMock).toBeTruthy()
		// @ts-ignore
		expect(Rundowns._isMock).toBeTruthy()
		// @ts-ignore
		expect(Segments._isMock).toBeTruthy()
		// @ts-ignore
		expect(ShowStyleBases._isMock).toBeTruthy()
		// @ts-ignore
		expect(ShowStyleVariants._isMock).toBeTruthy()
		// @ts-ignore
		expect(Snapshots._isMock).toBeTruthy()
		// @ts-ignore
		expect(Studios._isMock).toBeTruthy()
		// @ts-ignore
		expect(Timeline._isMock).toBeTruthy()
		// @ts-ignore
		expect(UserActionsLog._isMock).toBeTruthy()
	})
	test('Mock collection data', async ({ lifetime }) => {
		expect(await Studios.findFetchAsync({})).toHaveLength(0)

		MongoMock.mockSetData<DBStudio>(Studios, [
			{
				...defaultStudio(protectString<StudioId>('abc')),
				name: 'abc',
				_rundownVersionHash: 'abc',
			},
			{
				...defaultStudio(protectString<StudioId>('def')),
				name: 'def',
				_rundownVersionHash: 'def',
			},
		])

		expect(await Studios.findFetchAsync({})).toHaveLength(2)

		expect(
			await Studios.findOneAsync({
				_id: protectString<StudioId>('def'),
			})
		).toMatchObject({
			_id: 'def',
		})
		await Studios.updateAsync(protectString<StudioId>('abc'), {
			$set: {
				_rundownVersionHash: 'myHash',
			},
		})

		expect(
			await Studios.findOneAsync({
				name: 'abc',
			})
		).toMatchObject({
			_rundownVersionHash: 'myHash',
		})

		await Studios.removeAsync(protectString<StudioId>('def'))
		const studios = await Studios.findFetchAsync({})
		expect(studios).toHaveLength(1)

		const abort = createChildAbort(lifetime)
		await Studios.observeChanges({ _id: protectString<StudioId>('abc') }, {}, { signal: abort.signal })

		await Studios.insertAsync({
			...defaultStudio(protectString<StudioId>('xyz')),
			name: 'xyz',
			_rundownVersionHash: 'xyz',
		})
		expect(await Studios.findFetchAsync({})).toHaveLength(2)

		abort.abort()

		MongoMock.mockSetData(Studios, null)
		expect(await Studios.findFetchAsync({})).toHaveLength(0)
	})
	test('Mongo mock', async ({ lifetime }) => {
		const mockAdded = vi.fn()
		const mockChanged = vi.fn()
		const mockRemoved = vi.fn()

		const collection = createMockCollection<any>('testmock')

		const abort = createChildAbort(lifetime)
		await collection.observeChanges(
			{
				prop: 'b',
			},
			{
				added: mockAdded,
				changed: mockChanged,
				removed: mockRemoved,
			},
			{ signal: abort.signal }
		)

		expect(await collection.findFetchAsync({})).toHaveLength(0)

		const id = await collection.insertAsync({ prop: 'a' })
		expect(id).toBeTruthy()
		expect(await collection.findFetchAsync({})).toHaveLength(1)
		expect(await collection.removeAsync(id)).toEqual(1)
		expect(await collection.findFetchAsync({})).toHaveLength(0)

		expect(mockAdded).toHaveBeenCalledTimes(0)
		expect(mockChanged).toHaveBeenCalledTimes(0)
		expect(mockRemoved).toHaveBeenCalledTimes(0)

		const id2 = await collection.insertAsync({ prop: 'b' })
		await sleep(10)
		expect(mockAdded).toHaveBeenCalledTimes(1)
		expect(mockChanged).toHaveBeenCalledTimes(0)
		expect(mockRemoved).toHaveBeenCalledTimes(0)
		mockAdded.mockClear()

		await collection.updateAsync(id2, { $set: { name: 'test' } })
		await sleep(10)
		expect(mockAdded).toHaveBeenCalledTimes(0)
		expect(mockChanged).toHaveBeenCalledTimes(1)
		expect(mockRemoved).toHaveBeenCalledTimes(0)
		mockChanged.mockClear()

		await collection.removeAsync(id2)
		await sleep(10)
		expect(mockAdded).toHaveBeenCalledTimes(0)
		expect(mockChanged).toHaveBeenCalledTimes(0)
		expect(mockRemoved).toHaveBeenCalledTimes(1)

		abort.abort()
	})
})

function tempTestRandom() {
	return getRandomString()
}
