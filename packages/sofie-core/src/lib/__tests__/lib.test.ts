import { describe, test, expect, vi } from 'vitest'
import { TSR } from '@sofie-automation/blueprints-integration'
import {
	TimelineObjGeneric,
	TimelineObjType,
	TimelineComplete,
	deserializeTimelineBlob,
	serializeTimelineBlob,
} from '@sofie-automation/corelib/dist/dataModel/Timeline'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { StudioId, TimelineHash } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { Timeline } from '../../collections'
import { SaveIntoDbHooks, saveIntoDb, sumChanges, anythingChanged } from '../database'

describe('server/lib', () => {
	test('saveIntoDb', async () => {
		const mystudioObjs: Array<TimelineObjGeneric> = [
			{
				id: 'abc',
				enable: {
					start: 0,
				},
				layer: 'L1',
				content: { deviceType: TSR.DeviceType.ABSTRACT },
				objectType: TimelineObjType.RUNDOWN,
				classes: ['abc'], // to be removed
				priority: 0,
			},
			{
				id: 'abc2',
				enable: {
					start: 0,
				},
				layer: 'L1',
				content: { deviceType: TSR.DeviceType.ABSTRACT },
				objectType: TimelineObjType.RUNDOWN,
				priority: 0,
			},
		]
		await Timeline.mutableCollection.insertAsync({
			_id: protectString<StudioId>('myStudio'),
			timelineHash: protectString<TimelineHash>('abc'),
			generated: 1234,
			timelineBlob: serializeTimelineBlob(mystudioObjs),
			generationVersions: {} as any,
			regenerateTimelineToken: undefined,
			abPlaybackDebug: undefined,
		})

		const mystudio2Objs: Array<TimelineObjGeneric> = [
			{
				id: 'abc10',
				enable: {
					start: 0,
				},
				layer: 'L1',
				content: { deviceType: TSR.DeviceType.ABSTRACT },
				objectType: TimelineObjType.RUNDOWN,
				priority: 0,
			},
		]
		await Timeline.mutableCollection.insertAsync({
			_id: protectString<StudioId>('myStudio2'),
			timelineHash: protectString<TimelineHash>('abc'),
			generated: 1234,
			timelineBlob: serializeTimelineBlob(mystudio2Objs),
			generationVersions: {} as any,
			regenerateTimelineToken: undefined,
			abPlaybackDebug: undefined,
		})

		const options: SaveIntoDbHooks<any> = {
			beforeInsert: vi.fn((o) => o),
			beforeUpdate: vi.fn((o) => o),
			beforeRemove: vi.fn((o) => o),
			beforeDiff: vi.fn((o) => o),
			// insert: vi.fn((o) => o),
			// update: vi.fn((id, o,) => { return undefined }),
			// remove: vi.fn((o) => { return undefined }),
			afterInsert: vi.fn((_o) => {
				return undefined
			}),
			afterUpdate: vi.fn((_o) => {
				return undefined
			}),
			afterRemove: vi.fn((_o) => {
				return undefined
			}),
		}

		const changes = await saveIntoDb(
			Timeline.mutableCollection,
			{
				_id: protectString<StudioId>('myStudio'),
			},
			[
				{
					_id: protectString<StudioId>('myStudio'),
					timelineBlob: JSON.stringify([
						{
							id: 'abc',
							enable: {
								start: 0,
							},
							layer: 'L2', // changed property
							content: { deviceType: TSR.DeviceType.ABSTRACT },
							studioId: protectString<StudioId>('myStudio'),
						},
						{
							// insert object
							id: 'abc3',
							enable: {
								start: 0,
							},
							layer: 'L1',
							content: { deviceType: TSR.DeviceType.ABSTRACT },
							objectType: TimelineObjType.RUNDOWN,
						}, // remove abc2
					]),
				},
			],
			options
		)

		expect(
			await Timeline.countDocuments({
				_id: protectString<StudioId>('myStudio'),
			})
		).toEqual(1)
		const abc = (await Timeline.findOneAsync(protectString<StudioId>('myStudio'))) as TimelineComplete
		expect(abc).toBeTruthy()
		const timeline = deserializeTimelineBlob(abc.timelineBlob)
		expect(timeline).toHaveLength(2)
		expect(timeline[0].classes).toEqual(undefined)
		expect(timeline[0].layer).toEqual('L2')

		expect(
			await Timeline.countDocuments({
				_id: protectString<StudioId>('myStudio2'),
			})
		).toEqual(1)

		expect(options.beforeInsert).toHaveBeenCalledTimes(0) //- overwrites with single timeline object
		expect(options.beforeUpdate).toHaveBeenCalledTimes(1)
		expect(options.beforeRemove).toHaveBeenCalledTimes(0) // - overwrites with single timeline object
		expect(options.beforeDiff).toHaveBeenCalledTimes(1)
		expect(options.afterInsert).toHaveBeenCalledTimes(0)
		expect(options.afterUpdate).toHaveBeenCalledTimes(1)
		expect(options.afterRemove).toHaveBeenCalledTimes(0)

		expect(changes).toMatchObject({
			updated: 1,
		})
		expect(
			sumChanges(
				{
					added: 1,
					updated: 2,
					removed: 3,
				},
				changes
			)
		).toMatchObject({
			added: 1,
			updated: 3,
			removed: 3,
		})
	})
	test('anythingChanged', () => {
		expect(
			anythingChanged({
				added: 0,
				updated: 0,
				removed: 0,
			})
		).toBeFalsy()
		expect(
			anythingChanged({
				added: 1,
				updated: 0,
				removed: 0,
			})
		).toBeTruthy()
		expect(
			anythingChanged({
				added: 0,
				updated: 9,
				removed: 0,
			})
		).toBeTruthy()
		expect(
			anythingChanged({
				added: 0,
				updated: 0,
				removed: 547,
			})
		).toBeTruthy()
	})
})
