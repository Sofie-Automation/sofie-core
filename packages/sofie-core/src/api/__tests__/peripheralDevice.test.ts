import { describe, test, expect, beforeAll, beforeEach, vi } from 'vitest'
import {
	type PeripheralDevice,
	PeripheralDeviceCategory,
	PeripheralDeviceType,
} from '@sofie-automation/corelib/dist/dataModel/PeripheralDevice'
import { EmptyPieceTimelineObjectsBlob } from '@sofie-automation/corelib/dist/dataModel/Piece'
import { literal, getRandomId, getRandomString } from '@sofie-automation/corelib/dist/lib'
import { LogLevel } from '@sofie-automation/meteor-lib/dist/lib'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { getCurrentTime } from '../../lib/lib.js'
import { waitUntil } from '../../__mocks__/helpers/timers.js'
import { setupDefaultStudioEnvironment, type DefaultEnvironment } from '../../__mocks__/helpers/database.js'
import { setLogLevel } from '../../logging.js'
import type { IngestDeviceSecretSettings } from '@sofie-automation/corelib/dist/dataModel/PeripheralDeviceSettings/ingestDevice'
import type { MediaObject } from '@sofie-automation/shared-lib/dist/core/model/MediaObjects'
import {
	IBlueprintPieceType,
	PieceLifespan,
	PlaylistTimingType,
	StatusCode,
} from '@sofie-automation/blueprints-integration'
import { CreateFakeResult, QueueStudioJobSpy } from '../../__mocks__/worker.js'
import { makeMeteorCallForTest } from '../../__mocks__/helpers/methods.js'

import {
	type OnTimelineTriggerTimeProps,
	type StudioJobFunc,
	StudioJobs,
} from '@sofie-automation/corelib/dist/worker/studio'
import { PeripheralDeviceAPIMethods } from '@sofie-automation/shared-lib/dist/peripheralDevice/methodsAPI'
import { ServerPeripheralDeviceAPIClass } from '../peripheralDevice.js'
import type { PeripheralDeviceForDevice } from '@sofie-automation/shared-lib/dist/core/model/peripheralDevice'
import {
	type PeripheralDeviceInitOptions,
	PlayoutChangedType,
	type TimelineTriggerTimeResult,
} from '@sofie-automation/shared-lib/dist/peripheralDevice/peripheralDeviceAPI'
import type {
	MediaObjId,
	PartId,
	RundownId,
	RundownPlaylistId,
	SegmentId,
	PartInstanceId,
	PieceInstanceId,
	RundownPlaylistActivationId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import {
	MediaObjects,
	Parts,
	PeripheralDeviceCommands,
	PeripheralDevices,
	Pieces,
	RundownPlaylists,
	Rundowns,
	Segments,
} from '../../collections/index.js'
import { SupressLogMessages } from '../../__mocks__/suppressLogging.js'
import { JSONBlobStringify } from '@sofie-automation/shared-lib/dist/lib/JSONBlob'
import type { PeripheralDeviceCommand } from '@sofie-automation/corelib/dist/dataModel/PeripheralDeviceCommand'
import type { PeripheralDeviceId } from '@sofie-automation/server-core-integration'

vi.mock('../deviceTriggers/observer.js')

const MeteorCall = makeMeteorCallForTest({
	methods: PeripheralDeviceAPIMethods,
	class: ServerPeripheralDeviceAPIClass,
})

const DEBUG = false

describe('test peripheralDevice general API methods', () => {
	let device: PeripheralDevice
	let rundownID: RundownId
	let rundownPlaylistID: RundownPlaylistId
	let env: DefaultEnvironment
	beforeAll(async () => {
		env = await setupDefaultStudioEnvironment()
		device = env.ingestDevice
		rundownID = protectString<RundownId>('rundown0')
		rundownPlaylistID = protectString<RundownPlaylistId>('rundownPlaylist0')
		const rundownExternalID = 'rundown0'
		await RundownPlaylists.mutableCollection.insertAsync({
			_id: rundownPlaylistID,
			externalId: 'mock_rpl',
			name: 'Mock',
			studioId: env.studio._id,
			created: 0,
			modified: 0,
			defaultBrandingId: null,
			currentPartInfo: null,
			nextPartInfo: null,
			previousPartsInfo: [],
			activationId: protectString<RundownPlaylistActivationId>('active'),
			timing: {
				type: PlaylistTimingType.None,
			},
			rundownIdsInOrder: [rundownID],
			tTimers: [] as any,
		})
		await Rundowns.mutableCollection.insertAsync({
			_id: rundownID,
			externalId: rundownExternalID,
			studioId: env.studio._id,
			showStyleBaseId: env.showStyleBaseId,
			showStyleVariantId: env.showStyleVariantId,
			name: 'test rundown',
			created: 1000,
			playlistId: rundownPlaylistID,
			modified: getCurrentTime(),
			importVersions: {
				studio: 'wibble',
				showStyleBase: 'wobble',
				showStyleVariant: 'jelly',
				blueprint: 'on',
				core: 'plate',
			},
			source: {
				type: 'nrcs',
				peripheralDeviceId: env.ingestDevice._id,
				nrcsName: 'mockNRCS',
			},
			timing: {
				type: PlaylistTimingType.None,
			},
		})
		const segmentID: SegmentId = protectString<SegmentId>('segment0')
		const segmentExternalID = 'segment0'
		await Segments.mutableCollection.insertAsync({
			_id: segmentID,
			externalId: segmentExternalID,
			_rank: 0,
			rundownId: rundownID,
			name: 'Fire',
		})
		await Parts.mutableCollection.insertAsync({
			_id: protectString<PartId>('part000'),
			_rank: 0,
			externalId: 'part000',
			segmentId: segmentID,
			rundownId: rundownID,
			title: 'Part 000',
			expectedDurationWithTransition: undefined,
		})
		await Pieces.mutableCollection.insertAsync({
			_id: protectString('piece0001'),
			enable: {
				start: 0,
			},
			externalId: '',
			name: 'Mock',
			sourceLayerId: Object.keys(env.showStyleBase.sourceLayersWithOverrides.defaults)[0],
			outputLayerId: Object.keys(env.showStyleBase.outputLayersWithOverrides.defaults)[0],
			startPartId: protectString<PartId>('part000'),
			startSegmentId: segmentID,
			startRundownId: rundownID,
			lifespan: PieceLifespan.WithinPart,
			pieceType: IBlueprintPieceType.Normal,
			invalid: false,
			content: {},
			timelineObjectsString: EmptyPieceTimelineObjectsBlob,
		})
		await Parts.mutableCollection.insertAsync({
			_id: protectString<PartId>('part001'),
			_rank: 1,
			externalId: 'part001',
			segmentId: segmentID,
			rundownId: rundownID,
			title: 'Part 001',
			expectedDurationWithTransition: undefined,
		})
		await Segments.mutableCollection.insertAsync({
			_id: protectString<SegmentId>('segment1'),
			_rank: 1,
			externalId: 'segment01',
			rundownId: rundownID,
			name: 'Water',
		})
		await Segments.mutableCollection.insertAsync({
			_id: protectString<SegmentId>('segment2'),
			_rank: 2,
			externalId: 'segment02',
			rundownId: rundownID,
			name: 'Earth',
		})
	})
	beforeEach(async () => {
		QueueStudioJobSpy.mockReset()
		QueueStudioJobSpy.mockClear()
	})

	test('initialize', async () => {
		if (DEBUG) setLogLevel(LogLevel.DEBUG)

		expect(await PeripheralDevices.findOneAsync(device._id)).toBeTruthy()

		const options: PeripheralDeviceInitOptions = {
			category: PeripheralDeviceCategory.INGEST,
			type: PeripheralDeviceType.MOS,
			subType: 'mos_connection',
			name: 'test',
			connectionId: 'test',
			configManifest: {
				deviceConfigSchema: JSONBlobStringify({}),
				subdeviceManifest: {},
			},
			documentationUrl: 'http://example.com',
		}
		await MeteorCall.peripheralDevice.initialize(device._id, device.token, options)
		const initDevice = (await PeripheralDevices.findOneAsync(device._id)) as PeripheralDevice
		expect(initDevice).toBeTruthy()
		expect(initDevice.lastSeen).toBeGreaterThan(getCurrentTime() - 100)
		expect(initDevice.lastConnected).toBeGreaterThan(getCurrentTime() - 100)
		expect(initDevice.subType).toBe(options.subType)
	})

	test('setStatus', async () => {
		expect(await PeripheralDevices.findOneAsync(device._id)).toBeTruthy()
		expect(((await PeripheralDevices.findOneAsync(device._id)) as PeripheralDevice).status).toMatchObject({
			statusCode: StatusCode.GOOD,
		})
		await MeteorCall.peripheralDevice.setStatus(device._id, device.token, {
			statusCode: StatusCode.WARNING_MINOR,
			statusDetails: [{ message: "Something's not right" }],
		})
		expect(((await PeripheralDevices.findOneAsync(device._id)) as PeripheralDevice).status).toMatchObject({
			statusCode: StatusCode.WARNING_MINOR,
			statusDetails: [{ message: "Something's not right" }],
		})
	})

	test('setStatus with legacy messages', async () => {
		// Devices built against an older server-core-integration report `messages` and no `statusDetails`.
		// `statusDetails` is typed as required to encourage devices to send it, so this shape has to be
		// asserted, but Core still has to normalise it on ingest and store no `messages`:
		const legacyStatus: any = {
			statusCode: StatusCode.BAD,
			messages: ['Not enough workers'],
		}

		await MeteorCall.peripheralDevice.setStatus(device._id, device.token, legacyStatus)

		const status = ((await PeripheralDevices.findOneAsync(device._id)) as PeripheralDevice).status
		expect(status).toEqual({
			statusCode: StatusCode.BAD,
			statusDetails: [{ message: 'Not enough workers' }],
		})
	})

	test('getPeripheralDevice', async () => {
		const gotDevice: PeripheralDeviceForDevice = await MeteorCall.peripheralDevice.getPeripheralDevice(
			device._id,
			device.token
		)
		expect(gotDevice).toBeTruthy()
		expect(gotDevice._id).toBe(device._id)
	})

	test('ping', async () => {
		vi.useFakeTimers()
		const EPOCH = 10000
		vi.setSystemTime(EPOCH)

		// reset the lastSeen property so that this test is predictable, and not time-dependant
		await PeripheralDevices.updateAsync(device._id, {
			$set: {
				lastSeen: EPOCH,
			},
		})

		expect(await PeripheralDevices.findOneAsync(device._id)).toBeTruthy()
		const lastSeen = ((await PeripheralDevices.findOneAsync(device._id)) as PeripheralDevice).lastSeen

		await vi.advanceTimersByTimeAsync(1200)

		await MeteorCall.peripheralDevice.ping(device._id, device.token)
		await waitUntil(async () => {
			expect(((await PeripheralDevices.findOneAsync(device._id)) as PeripheralDevice).lastSeen).toBeGreaterThan(
				lastSeen
			)
		}, 1000)

		vi.useRealTimers()
	})

	test('determineDiffTime', async () => {
		const response = await MeteorCall.peripheralDevice.determineDiffTime()
		expect(response).toBeTruthy()
		expect(Math.abs(response.mean - 400)).toBeLessThan(10) // be about 400
		expect(response.stdDev).toBeLessThan(10)
		expect(response.stdDev).toBeGreaterThan(0.1)
	})

	test('getTimeDiff', async () => {
		const response = await MeteorCall.peripheralDevice.getTimeDiff()
		const now = getCurrentTime()
		expect(response).toBeTruthy()
		expect(response.currentTime).toBeGreaterThan(now - 30)
		expect(response.currentTime).toBeLessThan(now + 30)
		expect(response.systemRawTime).toBeGreaterThan(0)
		expect(response.diff).toBeDefined()
		expect(response.stdDev).toBeDefined()
		expect(response.good).toBeDefined()
	})

	test('getTime', async () => {
		const response = await MeteorCall.peripheralDevice.getTime()
		const now = getCurrentTime()
		expect(response).toBeGreaterThan(now - 30)
		expect(response).toBeLessThan(now + 30)
	})

	test('pingWithCommand and functionReply', async () => {
		vi.useFakeTimers()
		const EPOCH = 10000
		vi.setSystemTime(EPOCH)
		if (DEBUG) setLogLevel(LogLevel.DEBUG)

		// reset the lastSeen property so that this test is predictable, and not time-dependant
		await PeripheralDevices.updateAsync(device._id, {
			$set: {
				lastSeen: EPOCH,
			},
		})

		let resultErr = undefined
		let resultMessage = undefined
		const pingCompleted = vi.fn((err: any, msg: any) => {
			resultErr = err
			resultMessage = msg
		})

		// This is very odd. Ping command is sent and lastSeen updated before response
		const device2 = (await PeripheralDevices.findOneAsync(device._id)) as PeripheralDevice
		expect(device2).toBeTruthy()
		const lastSeen = device2.lastSeen

		vi.advanceTimersByTime(1200)

		// Note: the null is so that Metor doesnt try to use pingCompleted  as a callback instead of blocking
		const message = 'Waving!'
		await MeteorCall.peripheralDevice.pingWithCommand(device._id, device.token, message, pingCompleted)

		let command: PeripheralDeviceCommand | undefined
		await waitUntil(async () => {
			vi.runAllTicks()
			command = await PeripheralDeviceCommands.findOneAsync({
				deviceId: device._id,
			})
			expect(command).toBeTruthy()
		}, 1000)

		if (command === undefined) throw new Error('Command must be defined')
		expect(command.hasReply).toBeFalsy()
		expect(command.functionName).toBe('pingResponse')
		expect(command.args).toEqual([message])

		expect(resultErr).toBeUndefined()
		expect(resultMessage).toBeUndefined()

		const replyMessage = 'Waving back!'
		await MeteorCall.peripheralDevice.functionReply(device._id, device.token, command._id, undefined, replyMessage)

		vi.advanceTimersByTime(1200)

		expect(await PeripheralDeviceCommands.findOneAsync({})).toBeTruthy()
		await waitUntil(async () => {
			expect(await PeripheralDeviceCommands.findOneAsync({})).toBeFalsy()
		}, 100)

		await waitUntil(async () => {
			vi.runAllTicks()
			expect(((await PeripheralDevices.findOneAsync(device._id)) as PeripheralDevice).lastSeen).toBeGreaterThan(
				lastSeen
			)
		}, 1000)

		expect(resultErr).toBeNull()
		expect(resultMessage).toEqual(replyMessage)
		vi.useRealTimers()
	})

	test('playoutPlaybackChanged', async () => {
		if (DEBUG) setLogLevel(LogLevel.DEBUG)

		QueueStudioJobSpy.mockImplementation(async () => CreateFakeResult(Promise.resolve(null)))

		const partInstanceId = getRandomId<PartInstanceId>()
		const pieceInstanceId = getRandomId<PieceInstanceId>()
		const time0 = getCurrentTime()
		const time1 = getCurrentTime()
		const time2 = getCurrentTime()
		const time3 = getCurrentTime()
		await MeteorCall.peripheralDevice.playoutPlaybackChanged(device._id, device.token, {
			rundownPlaylistId: rundownPlaylistID,
			changes: [
				{
					type: PlayoutChangedType.PART_PLAYBACK_STARTED,
					objId: 'object-id',
					data: {
						partInstanceId,
						time: time0,
					},
				},
				{
					type: PlayoutChangedType.PART_PLAYBACK_STOPPED,
					objId: 'object-id',
					data: {
						partInstanceId,
						time: time1,
					},
				},
				{
					type: PlayoutChangedType.PIECE_PLAYBACK_STARTED,
					objId: 'object-id',
					data: {
						partInstanceId,
						pieceInstanceId,
						time: time2,
					},
				},
				{
					type: PlayoutChangedType.PIECE_PLAYBACK_STOPPED,
					objId: 'object-id',
					data: {
						partInstanceId,
						pieceInstanceId,
						time: time3,
					},
				},
			],
		})

		expect(QueueStudioJobSpy).toHaveBeenCalledTimes(1)
		expect(QueueStudioJobSpy).toHaveBeenNthCalledWith(
			1,
			StudioJobs.OnPlayoutPlaybackChanged,
			device.studioAndConfigId!.studioId,
			literal<Parameters<StudioJobFunc[StudioJobs.OnPlayoutPlaybackChanged]>[0]>({
				playlistId: rundownPlaylistID,
				changes: [
					{
						type: PlayoutChangedType.PART_PLAYBACK_STARTED,
						objId: 'object-id',
						data: {
							partInstanceId,
							time: time0,
						},
					},
					{
						type: PlayoutChangedType.PART_PLAYBACK_STOPPED,
						objId: 'object-id',
						data: {
							partInstanceId,
							time: time1,
						},
					},
					{
						type: PlayoutChangedType.PIECE_PLAYBACK_STARTED,
						objId: 'object-id',
						data: {
							partInstanceId,
							pieceInstanceId,
							time: time2,
						},
					},
					{
						type: PlayoutChangedType.PIECE_PLAYBACK_STOPPED,
						objId: 'object-id',
						data: {
							partInstanceId,
							pieceInstanceId,
							time: time3,
						},
					},
				],
			})
		)
	})

	test('timelineTriggerTime', async () => {
		if (DEBUG) setLogLevel(LogLevel.DEBUG)

		QueueStudioJobSpy.mockImplementation(async () => CreateFakeResult(Promise.resolve(null)))

		const timelineTriggerTimeResult: TimelineTriggerTimeResult = []
		for (let i = 0; i < 10; i++) {
			timelineTriggerTimeResult.push({
				id: getRandomString(),
				time: getCurrentTime(),
			})
		}

		await MeteorCall.peripheralDevice.timelineTriggerTime(device._id, device.token, timelineTriggerTimeResult)

		expect(QueueStudioJobSpy).toHaveBeenCalledTimes(1)
		expect(QueueStudioJobSpy).toHaveBeenNthCalledWith(
			1,
			StudioJobs.OnTimelineTriggerTime,
			device.studioAndConfigId!.studioId,
			literal<OnTimelineTriggerTimeProps>({
				results: timelineTriggerTimeResult,
			})
		)
	})

	test('killProcess with a rundown present', async () => {
		// test this does not shutdown because Rundown stored
		if (DEBUG) setLogLevel(LogLevel.DEBUG)
		SupressLogMessages.suppressLogMessage(/Unable to run killProcess/i)
		await expect(MeteorCall.peripheralDevice.killProcess(device._id, device.token, true)).rejects.toThrowSofieError(
			400,
			`Unable to run killProcess: Rundowns not empty!`
		)
	})

	test('testMethod', async () => {
		if (DEBUG) setLogLevel(LogLevel.DEBUG)
		const result = await MeteorCall.peripheralDevice.testMethod(device._id, device.token, 'european')
		expect(result).toBe('european')
		SupressLogMessages.suppressLogMessage(/Error thrown/i)
		await expect(
			MeteorCall.peripheralDevice.testMethod(device._id, device.token, 'european', true)
		).rejects.toThrowSofieError(418, `Error thrown, as requested`)
	})

	// eslint-disable-next-line vitest/no-commented-out-tests
	/*
	test('timelineTriggerTime', () => {
		if (DEBUG) setLogLevel(LogLevel.DEBUG)
		let timelineTriggerTimeResult: PeripheralDeviceAPI.TimelineTriggerTimeResult = [
			{ id: 'wibble', time: getCurrentTime() }, { id: 'wobble', time: getCurrentTime() - 100 }]
		Meteor.call(PeripheralDeviceAPIMethods.timelineTriggerTime, device._id, device.token, timelineTriggerTimeResult)
	})
	*/

	test('requestUserAuthToken', async () => {
		if (DEBUG) setLogLevel(LogLevel.DEBUG)

		SupressLogMessages.suppressLogMessage(/can only request user auth token/i)
		await expect(
			MeteorCall.peripheralDevice.requestUserAuthToken(device._id, device.token, 'https://auth.url/')
		).rejects.toThrowSofieError(400, 'can only request user auth token for peripheral device of spreadsheet type')

		await PeripheralDevices.updateAsync(device._id, {
			$set: {
				type: PeripheralDeviceType.SPREADSHEET,
			},
		})
		await MeteorCall.peripheralDevice.requestUserAuthToken(device._id, device.token, 'https://auth.url/')
		const deviceWithAccessToken = (await PeripheralDevices.findOneAsync(device._id)) as PeripheralDevice
		expect(deviceWithAccessToken).toBeTruthy()
		expect(deviceWithAccessToken.accessTokenUrl).toBe('https://auth.url/')

		await PeripheralDevices.updateAsync(device._id, {
			$set: {
				type: PeripheralDeviceType.MOS,
			},
		})
	})

	// Should only really work for SpreadsheetDevice
	test('storeAccessToken', async () => {
		if (DEBUG) setLogLevel(LogLevel.DEBUG)
		SupressLogMessages.suppressLogMessage(/can only store access token/i)
		await expect(
			MeteorCall.peripheralDevice.storeAccessToken(device._id, device.token, 'https://auth.url/')
		).rejects.toThrowSofieError(400, 'can only store access token for peripheral device of spreadsheet type')

		await PeripheralDevices.updateAsync(device._id, {
			$set: {
				type: PeripheralDeviceType.SPREADSHEET,
			},
		})

		await MeteorCall.peripheralDevice.storeAccessToken(device._id, device.token, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')
		const deviceWithSecretToken = (await PeripheralDevices.findOneAsync(device._id)) as PeripheralDevice
		expect(deviceWithSecretToken).toBeTruthy()
		expect(deviceWithSecretToken.accessTokenUrl).toBe('')
		expect((deviceWithSecretToken.secretSettings as IngestDeviceSecretSettings).accessToken).toBe(
			'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
		)
		expect(deviceWithSecretToken.secretSettingsStatus?.accessToken).toBe(true)
	})

	test('uninitialize', async () => {
		if (DEBUG) setLogLevel(LogLevel.DEBUG)
		await MeteorCall.peripheralDevice.unInitialize(device._id, device.token)
		expect(await PeripheralDevices.findOneAsync({})).toBeFalsy()

		device = (await setupDefaultStudioEnvironment()).ingestDevice
		expect(await PeripheralDevices.findOneAsync({})).toBeTruthy()
	})

	// Note: this test fails, due to a backwards-compatibility hack in #c579c8f0
	// eslint-disable-next-line vitest/no-commented-out-tests
	// test('initialize with bad arguments', () => {
	// 	let options: PeripheralDeviceInitOptions = {
	// 		category: PeripheralDeviceCategory.INGEST,
	// 		type: PeripheralDeviceType.MOS,
	// 		subType: 'mos_connection',
	// 		name: 'test',
	// 		connectionId: 'test',
	// 		configManifest: {
	// 			deviceConfigSchema: JSONBlobStringify({}),
	//			subdeviceManifest: {}
	// 		},
	// 	}

	// 	try {
	// 		Meteor.call(PeripheralDeviceAPIMethods.initialize, device._id, device.token.slice(0, -1), options)
	// 		fail('expected to throw')
	// 	} catch (e) {
	// 		expect(e.message).toBe(`[401] Not allowed access to peripheralDevice`)
	// 	}
	// })

	// eslint-disable-next-line vitest/no-commented-out-tests
	// test('setStatus with bad arguments', () => {
	// 	try {
	// 		Meteor.call(PeripheralDeviceAPIMethods.setStatus, 'wibbly', device.token, { statusCode: 0 })
	// 		fail('expected to throw')
	// 	} catch (e) {
	// 		expect(e.message).toBe(`[404] PeripheralDevice "wibbly" not found`)
	// 	}

	// 	try {
	// 		Meteor.call(PeripheralDeviceAPIMethods.setStatus, device._id, device.token.slice(0, -1), { statusCode: 0 })
	// 		fail('expected to throw')
	// 	} catch (e) {
	// 		expect(e.message).toBe(`[401] Not allowed access to peripheralDevice`)
	// 	}

	// 	try {
	// 		Meteor.call(PeripheralDeviceAPIMethods.setStatus, device._id, device.token, { statusCode: 42 })
	// 		fail('expected to throw')
	// 	} catch (e) {
	// 		expect(e.message).toBe(`[400] device status code is not known`)
	// 	}
	// })

	test('removePeripheralDevice', async () => {
		{
			const deviceObj = await PeripheralDevices.findOneAsync(device?._id)
			expect(deviceObj).toBeDefined()

			await MeteorCall.peripheralDevice.removePeripheralDevice(device._id)
		}

		{
			const deviceObj = await PeripheralDevices.findOneAsync(device?._id)
			expect(deviceObj).toBeUndefined()
		}
	})

	// test Media Scanner API
	describe('Media Scanner API', () => {
		let deviceId: PeripheralDeviceId
		const MOCK_COLLECTION = 'MockCollection'
		const MOCK_MEDIA_ID = 'SOME_FILE'.toUpperCase()
		const MOCK_OBJID = getRandomString()
		beforeEach(async () => {
			deviceId = getRandomId()
			env = await setupDefaultStudioEnvironment()
			await PeripheralDevices.insertAsync({
				_id: deviceId,
				name: 'Mock Media Manager',
				deviceName: 'Media Manager',
				studioAndConfigId: {
					studioId: env.studio._id,
					configId: 'test',
				},
				category: PeripheralDeviceCategory.PLAYOUT,
				configManifest: {
					deviceConfigSchema: JSONBlobStringify({}),
					subdeviceManifest: {},
				},
				connected: true,
				connectionId: '0',
				created: 0,
				lastConnected: 0,
				lastSeen: 0,
				status: {
					statusCode: StatusCode.GOOD,
					statusDetails: [],
				},
				subType: '_process',
				token: 'MockToken',
				type: PeripheralDeviceType.PLAYOUT,
			})
			device = (await PeripheralDevices.findOneAsync(deviceId))!

			await MediaObjects.removeAsync({
				collectionId: MOCK_COLLECTION,
			})
			await MediaObjects.insertAsync({
				_id: protectString<MediaObjId>(MOCK_COLLECTION + '_' + MOCK_OBJID),
				_rev: '1',
				_attachments: {},
				cinf: '',
				collectionId: MOCK_COLLECTION,
				mediaId: MOCK_MEDIA_ID,
				mediaPath: '',
				mediaSize: 10,
				mediaTime: 0,
				objId: MOCK_OBJID,
				studioId: device.studioAndConfigId!.studioId,
				thumbSize: 0,
				thumbTime: 0,
				tinf: '',
			})
		})
		test('getMediaObjectRevisions', async () => {
			const mobjects = (
				await MediaObjects.findFetchAsync({
					studioId: device.studioAndConfigId!.studioId,
				})
			).map((mo) => ({
				_id: mo._id,
				_rev: mo._rev,
			}))
			expect(mobjects.length).toBeGreaterThan(0)

			const revs = await MeteorCall.peripheralDevice.getMediaObjectRevisions(
				device._id,
				device.token,
				MOCK_COLLECTION
			)

			expect(revs.length).toBe(mobjects.length)
			expect(mobjects).toMatchObject(mobjects)
		})
		describe('updateMediaObject', () => {
			test('update', async () => {
				const mo = (await MediaObjects.findOneAsync({
					collectionId: MOCK_COLLECTION,
					studioId: device.studioAndConfigId!.studioId,
				})) as MediaObject
				expect(mo).toBeTruthy()

				const newMo = Object.assign({}, mo)
				newMo._rev = '2'
				newMo.cinf = 'MOCK CINF'

				await MeteorCall.peripheralDevice.updateMediaObject(
					device._id,
					device.token,
					MOCK_COLLECTION,
					mo.objId,
					newMo
				)

				const updateMo = await MediaObjects.findOneAsync({
					collectionId: MOCK_COLLECTION,
					studioId: device.studioAndConfigId!.studioId,
				})
				expect(updateMo).toMatchObject(newMo)
			})
			test('remove', async () => {
				const mo = (await MediaObjects.findOneAsync({
					collectionId: MOCK_COLLECTION,
					studioId: device.studioAndConfigId!.studioId,
				})) as MediaObject
				expect(mo).toBeTruthy()

				await MeteorCall.peripheralDevice.updateMediaObject(
					device._id,
					device.token,
					MOCK_COLLECTION,
					mo.objId,
					null
				)

				const updateMo = await MediaObjects.findOneAsync({
					collectionId: MOCK_COLLECTION,
					studioId: device.studioAndConfigId!.studioId,
				})
				expect(updateMo).toBeFalsy()
			})
		})
	})
})
