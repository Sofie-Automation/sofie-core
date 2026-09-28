import { describe, test, expect, vi } from 'vitest'
import { protectString } from '@sofie-automation/shared-lib/dist/lib/protectedString.js'
import type { PeripheralDeviceId } from '@sofie-automation/shared-lib/dist/core/model/Ids.js'
import { StatusCode } from '@sofie-automation/shared-lib/dist/lib/status.js'
import {
	PeripheralDeviceCategory,
	PeripheralDeviceType,
	PERIPHERAL_SUBTYPE_PROCESS,
} from '@sofie-automation/shared-lib/dist/peripheralDevice/peripheralDeviceAPI.js'
import { CoreConnection, PeripheralDevicePubSub, PeripheralDevicePubSubCollectionsNames } from '../index.js'
import type { DDPConnectorOptions } from '../lib/ddpClient.js'
// The mock lives in src/__mocks__, which vitest doesn't search for node_modules mocks
vi.mock('ws', async () => import('../__mocks__/ws.js'))

process.on('unhandledRejection', (reason) => {
	console.log('Unhandled Promise rejection!', reason)
})

const orgSetTimeout = setTimeout

const defaultDeviceId = protectString<PeripheralDeviceId>('JestTest')

describe('coreConnection', () => {
	const coreHost = '127.0.0.1'
	const corePort = 3000

	async function wait(time: number): Promise<void> {
		return new Promise((resolve) => {
			orgSetTimeout(() => {
				resolve()
			}, time)
		})
	}

	test('Just setup CoreConnection', async () => {
		const core = new CoreConnection({
			deviceId: defaultDeviceId,
			deviceToken: 'abcd',
			deviceCategory: PeripheralDeviceCategory.PLAYOUT,
			deviceType: PeripheralDeviceType.PLAYOUT,
			deviceName: 'Jest test framework',
			documentationUrl: 'http://example.com',
			versions: {},
			configManifest: {} as any,
		})

		const onConnectionChanged = vi.fn()
		const onConnected = vi.fn()
		const onDisconnected = vi.fn()
		core.onConnectionChanged(onConnectionChanged)
		core.onConnected(onConnected)
		core.onDisconnected(onDisconnected)

		expect(core.connected).toEqual(false)
	})

	test('connection and basic Core functionality', async () => {
		const core = new CoreConnection({
			deviceId: defaultDeviceId,
			deviceToken: 'abcd',
			deviceCategory: PeripheralDeviceCategory.PLAYOUT,
			deviceType: PeripheralDeviceType.PLAYOUT,
			deviceName: 'Jest test framework',
			documentationUrl: 'http://example.com',
			versions: {},
			configManifest: {} as any,
		})

		const onConnectionChanged = vi.fn()
		const onConnected = vi.fn()
		const onDisconnected = vi.fn()
		const onError = vi.fn()
		core.onConnectionChanged(onConnectionChanged)
		core.onConnected(onConnected)
		core.onDisconnected(onDisconnected)

		core.onError(onError)

		expect(core.connected).toEqual(false)
		// Initiate connection to Core:

		let id = await core.init({
			host: coreHost,
			port: corePort,
		})

		expect(core.connected).toEqual(true)
		expect(id).toEqual(core.deviceId)

		expect(onConnectionChanged).toHaveBeenCalledTimes(1)
		expect(onConnectionChanged.mock.calls[0][0]).toEqual(true)
		expect(onConnected).toHaveBeenCalledTimes(1)
		expect(onDisconnected).toHaveBeenCalledTimes(0)

		// Set some statuses:

		let statusResponse = await core.setStatus({
			statusCode: StatusCode.WARNING_MAJOR,
			statusDetails: [{ message: 'testing testing' }],
		})

		expect(statusResponse).toMatchObject({
			statusCode: StatusCode.WARNING_MAJOR,
		})

		statusResponse = await core.setStatus({
			statusCode: StatusCode.GOOD,
			statusDetails: [],
		})

		expect(statusResponse).toMatchObject({
			statusCode: StatusCode.GOOD,
		})

		// Observe data:
		const observer = core.observe(PeripheralDevicePubSubCollectionsNames.peripheralDeviceForDevice)
		observer.added = vi.fn()
		observer.changed = vi.fn()
		observer.removed = vi.fn()

		// Subscribe to data:
		const coll0 = core.getCollection(PeripheralDevicePubSubCollectionsNames.peripheralDeviceForDevice)
		expect(coll0.findOne(id)).toBeFalsy()
		const subId = await core.autoSubscribe(PeripheralDevicePubSub.peripheralDeviceForDevice, id)
		const coll1 = core.getCollection(PeripheralDevicePubSubCollectionsNames.peripheralDeviceForDevice)
		expect(coll1.findOne(id)).toMatchObject({
			_id: id,
		})
		expect(observer.added).toHaveBeenCalledTimes(1)

		// Call a method
		await expect(core.callMethodRaw('peripheralDevice.testMethod', ['return123'])).resolves.toEqual('return123')
		// Call a method which will throw error:
		await expect(core.callMethodRaw('peripheralDevice.testMethod', ['abcd', true])).rejects.toMatchObject({
			error: 418,
			reason: expect.stringContaining('error'),
		})
		// Call an unknown method
		await expect(core.callMethodRaw('myunknownMethod123', ['a', 'b'])).rejects.toMatchObject({
			error: 404,
			reason: expect.stringContaining('error'),
		})

		// Unsubscribe:
		core.unsubscribe(subId)

		await wait(200) // wait for unsubscription to go through

		expect(observer.removed).toHaveBeenCalledTimes(1)

		// Uninitialize

		id = await core.unInitialize()

		expect(id).toEqual(core.deviceId)

		// Set the status now (should cause an error)
		await expect(
			core.setStatus({
				statusCode: StatusCode.GOOD,				statusDetails: [],			})
		).rejects.toMatchObject({
			error: 404,
		})

		expect(onConnectionChanged).toHaveBeenCalledTimes(1)
		// Close connection:
		await core.destroy()

		expect(core.connected).toEqual(false)
		expect(onConnectionChanged).toHaveBeenCalledTimes(2)
		expect(onConnectionChanged.mock.calls[1][0]).toEqual(false)
		expect(onConnected).toHaveBeenCalledTimes(1)
		expect(onDisconnected).toHaveBeenCalledTimes(1)

		expect(onError).toHaveBeenCalledTimes(0)
	})

	test('Connection timeout', async () => {
		const core = new CoreConnection({
			deviceId: defaultDeviceId,
			deviceToken: 'abcd',
			deviceCategory: PeripheralDeviceCategory.PLAYOUT,
			deviceType: PeripheralDeviceType.PLAYOUT,
			deviceName: 'Jest test framework',
			documentationUrl: 'http://example.com',
			versions: {},
			configManifest: {} as any,
		})

		const onConnectionChanged = vi.fn()
		const onConnected = vi.fn()
		const onDisconnected = vi.fn()
		const onFailed = vi.fn()
		const onError = vi.fn()
		core.onConnectionChanged(onConnectionChanged)
		core.onConnected(onConnected)
		core.onDisconnected(onDisconnected)
		core.onFailed(onFailed)
		core.onError(onError)

		expect(core.connected).toEqual(false)
		// Initiate connection to Core:

		await expect(
			core.init({
				host: '127.0.0.999',
				port: corePort,
			})
		).rejects.toMatchObject({
			message: 'Network error',
		})

		expect(core.connected).toEqual(false)

		await core.destroy()
	})

	test('Connection recover from close', async () => {
		const core = new CoreConnection({
			deviceId: defaultDeviceId,
			deviceToken: 'abcd',
			deviceCategory: PeripheralDeviceCategory.PLAYOUT,
			deviceType: PeripheralDeviceType.PLAYOUT,
			deviceName: 'Jest test framework',
			documentationUrl: 'http://example.com',
			versions: {},
			configManifest: {} as any,
		})

		const onConnectionChanged = vi.fn()
		const onConnected = vi.fn()
		const onDisconnected = vi.fn()
		const onFailed = vi.fn()
		const onError = vi.fn()
		core.onConnectionChanged(onConnectionChanged)
		core.onConnected(onConnected)
		core.onDisconnected(onDisconnected)
		core.onFailed(onFailed)
		core.onError(onError)

		expect(core.connected).toEqual(false)
		// Initiate connection to Core:

		await core.init({
			host: coreHost,
			port: corePort,
		})
		expect(core.connected).toEqual(true)

		// Force-close the socket:
		core.ddp.ddpClient?.socket?.close()

		await wait(10)
		expect(core.connected).toEqual(false)

		await wait(1300)
		// should have reconnected by now

		expect(core.connected).toEqual(true)

		await core.destroy()
	})

	test('autoSubscription', async () => {
		const core = new CoreConnection({
			deviceId: defaultDeviceId,
			deviceToken: 'abcd',
			deviceCategory: PeripheralDeviceCategory.PLAYOUT,
			deviceType: PeripheralDeviceType.PLAYOUT,
			deviceName: 'Jest test framework',
			documentationUrl: 'http://example.com',
			versions: {},
			configManifest: {} as any,
		})

		const onConnectionChanged = vi.fn()
		const onConnected = vi.fn()
		const onDisconnected = vi.fn()
		const onFailed = vi.fn()
		const onError = vi.fn()
		core.onConnectionChanged(onConnectionChanged)
		core.onConnected(onConnected)
		core.onDisconnected(onDisconnected)
		core.onFailed(onFailed)
		core.onError(onError)

		expect(core.connected).toEqual(false)
		// Initiate connection to Core:

		await core.init({
			host: coreHost,
			port: corePort,
		})
		expect(core.connected).toEqual(true)

		const observerAdded = vi.fn()
		const observerChanged = vi.fn()
		const observerRemoved = vi.fn()
		const observer = core.observe(PeripheralDevicePubSubCollectionsNames.peripheralDeviceForDevice)
		observer.added = observerAdded
		observer.changed = observerChanged
		observer.removed = observerRemoved

		await core.autoSubscribe(PeripheralDevicePubSub.peripheralDeviceForDevice, defaultDeviceId)

		expect(observerAdded).toHaveBeenCalledTimes(1)

		await core.setStatus({
			statusCode: StatusCode.GOOD,
			statusDetails: [{ message: 'Jest A ' + Date.now() }],
		})
		await wait(300)
		expect(observerChanged).toHaveBeenCalledTimes(1)

		// Force-close the socket:
		core.ddp.ddpClient?.socket?.close()

		await wait(10)
		expect(core.connected).toEqual(false)

		await wait(1300)
		// should have reconnected by now
		expect(core.connected).toEqual(true)

		observerChanged.mockClear()
		await core.setStatus({
			statusCode: StatusCode.GOOD,
			statusDetails: [{ message: 'Jest B' + Date.now() }],
		})
		await wait(300)
		expect(observerChanged).toHaveBeenCalledTimes(1)

		await core.destroy()
	})

	test('Connection recover from a close that lasts some time', async () => {
		const core = new CoreConnection({
			deviceId: defaultDeviceId,
			deviceToken: 'abcd',
			deviceCategory: PeripheralDeviceCategory.PLAYOUT,
			deviceType: PeripheralDeviceType.PLAYOUT,
			deviceName: 'Jest test framework',
			documentationUrl: 'http://example.com',
			versions: {},
			configManifest: {} as any,
		})

		const onConnectionChanged = vi.fn()
		const onConnected = vi.fn()
		const onDisconnected = vi.fn()
		const onFailed = vi.fn()
		const onError = vi.fn()
		core.onConnectionChanged(onConnectionChanged)
		core.onConnected(onConnected)
		core.onDisconnected(onDisconnected)
		core.onFailed(onFailed)
		core.onError(onError)

		expect(core.connected).toEqual(false)
		// Initiate connection to Core:

		const options: DDPConnectorOptions = {
			host: coreHost,
			port: corePort,
			autoReconnect: true,
			autoReconnectTimer: 100,
		}
		await core.init(options)
		expect(core.connected).toEqual(true)

		// temporary scramble the ddp host:
		options.host = '127.0.0.9'
		core.ddp.ddpClient?.resetOptions(options)
		// Force-close the socket:
		core.ddp.ddpClient?.socket?.close()

		await wait(10)
		expect(core.connected).toEqual(false)

		await wait(1000) // allow for some reconnections

		// restore ddp host:
		options.host = '127.0.0.1'
		core.ddp.ddpClient?.resetOptions(options)
		await wait(1000)
		// should have reconnected by now

		expect(core.connected).toEqual(true)

		await core.destroy()
	})

	test('Parent connections', async () => {
		const coreParent = new CoreConnection({
			deviceId: defaultDeviceId,
			deviceToken: 'abcd',
			deviceCategory: PeripheralDeviceCategory.PLAYOUT,
			deviceType: PeripheralDeviceType.PLAYOUT,
			deviceName: 'Jest test framework',
			documentationUrl: 'http://example.com',
			versions: {},
			configManifest: {} as any,
		})
		const onError = vi.fn()
		coreParent.onError(onError)

		const parentOnConnectionChanged = vi.fn()
		coreParent.onConnectionChanged(parentOnConnectionChanged)

		let id = await coreParent.init({
			host: coreHost,
			port: corePort,
		})
		expect(coreParent.connected).toEqual(true)

		const coreChild = await coreParent.createChild({
			deviceId: protectString<PeripheralDeviceId>('JestTestChild'),
			deviceSubType: PERIPHERAL_SUBTYPE_PROCESS,
			deviceName: 'Jest test framework child',
		})

		const onChildError = vi.fn()
		coreChild.on('error', onChildError)

		expect(coreChild.connected).toEqual(true)

		// Set some statuses:
		let statusResponse = await coreChild.setStatus({
			statusCode: StatusCode.WARNING_MAJOR,
			statusDetails: [{ message: 'testing testing' }],
		})

		expect(statusResponse).toMatchObject({
			statusCode: StatusCode.WARNING_MAJOR,
		})

		statusResponse = await coreChild.setStatus({
			statusCode: StatusCode.GOOD,
			statusDetails: [],
		})

		expect(statusResponse).toMatchObject({
			statusCode: StatusCode.GOOD,
		})

		// Uninitialize:

		id = await coreChild.unInitialize()

		expect(id).toEqual(coreChild.deviceId)

		// Set the status now (should cause an error)
		await expect(
			coreChild.setStatus({
				statusCode: StatusCode.GOOD,				statusDetails: [],			})
		).rejects.toMatchObject({
			error: 404,
		})

		await coreParent.destroy()
		await coreChild.destroy()

		expect(onError).toHaveBeenCalledTimes(0)
		expect(onChildError).toHaveBeenCalledTimes(0)
	})

	test('Parent destroy', async () => {
		const coreParent = new CoreConnection({
			deviceId: defaultDeviceId,
			deviceToken: 'abcd',
			deviceCategory: PeripheralDeviceCategory.PLAYOUT,
			deviceType: PeripheralDeviceType.PLAYOUT,
			deviceName: 'Jest test framework',
			documentationUrl: 'http://example.com',
			versions: {},
			configManifest: {} as any,
		})
		const onParentError = vi.fn()
		coreParent.onError(onParentError)

		await coreParent.init({
			host: coreHost,
			port: corePort,
		})

		// Set child connection:
		const coreChild0 = await coreParent.createChild({
			deviceId: protectString<PeripheralDeviceId>('JestTestChild'),
			deviceSubType: PERIPHERAL_SUBTYPE_PROCESS,
			deviceName: 'Jest test framework child',
		})

		const onChildError = vi.fn()
		coreChild0.on('error', onChildError)

		expect(coreChild0.connected).toEqual(true)

		// Close parent connection:
		await coreParent.destroy() // This will also close all children

		expect(coreChild0.connected).toEqual(false)

		// connect parent again:

		await coreParent.init({
			host: coreHost,
			port: corePort,
		})

		// Create a new child connection:
		const coreChild2 = await coreParent.createChild({
			deviceId: protectString<PeripheralDeviceId>('JestTestChild'),
			deviceSubType: PERIPHERAL_SUBTYPE_PROCESS,
			deviceName: 'Jest test framework child',
		})

		const onChildError2 = vi.fn()
		coreChild2.on('error', onChildError2)

		expect(coreChild2.connected).toEqual(true)

		await coreParent.destroy()
		await coreChild2.destroy()

		expect(onChildError).toHaveBeenCalledTimes(0)
		expect(onParentError).toHaveBeenCalledTimes(0)
	})

	test('Child destroy', async () => {
		const coreParent = new CoreConnection({
			deviceId: defaultDeviceId,
			deviceToken: 'abcd',
			deviceCategory: PeripheralDeviceCategory.PLAYOUT,
			deviceType: PeripheralDeviceType.PLAYOUT,
			deviceName: 'Jest test framework',
			documentationUrl: 'http://example.com',
			versions: {},
			configManifest: {} as any,
		})
		const onParentError = vi.fn()
		coreParent.onError(onParentError)
		await coreParent.init({
			host: coreHost,
			port: corePort,
		})

		// Set child connection:
		const coreChild = await coreParent.createChild({
			deviceId: protectString<PeripheralDeviceId>('JestTestChild'),
			deviceSubType: PERIPHERAL_SUBTYPE_PROCESS,
			deviceName: 'Jest test framework child',
		})

		const onChildError = vi.fn()
		coreChild.on('error', onChildError)

		expect(coreChild.connected).toEqual(true)

		// Close parent connection:
		await coreChild.destroy()

		expect(coreChild.connected).toEqual(false)

		await coreParent.destroy()

		expect(onParentError).toHaveBeenCalledTimes(0)
		expect(onChildError).toHaveBeenCalledTimes(0)
	})

	test('callMethodLowPrio', async () => {
		const core = new CoreConnection({
			deviceId: defaultDeviceId,
			deviceToken: 'abcd',
			deviceCategory: PeripheralDeviceCategory.PLAYOUT,
			deviceType: PeripheralDeviceType.PLAYOUT,
			deviceName: 'Jest test framework',
			documentationUrl: 'http://example.com',
			versions: {},
			configManifest: {} as any,
		})

		const onError = vi.fn()
		core.onError(onError)

		await core.init({
			host: coreHost,
			port: corePort,
		})

		expect(core.connected).toEqual(true)

		// Call a method
		await expect(core.callMethodRaw('peripheralDevice.testMethod', ['return123'])).resolves.toEqual('return123')
		// Call a low-prio method
		await expect(core.callMethodLowPrioRaw('peripheralDevice.testMethod', ['low123'])).resolves.toEqual('low123')

		// method should be called before low-prio:
		let i = 0
		const r = await Promise.all([
			core.callMethodLowPrioRaw('peripheralDevice.testMethod', ['low1']).then((res) => {
				expect(res).toEqual('low1')
				return i++
			}),
			core.callMethodLowPrioRaw('peripheralDevice.testMethod', ['low2']).then((res) => {
				expect(res).toEqual('low2')
				return i++
			}),
			core.callMethodRaw('peripheralDevice.testMethod', ['normal1']).then((res) => {
				expect(res).toEqual('normal1')
				return i++
			}),
		])

		expect(r[0]).toBeGreaterThan(r[2]) // because callMethod should have run before callMethodLowPrio
		expect(r[1]).toBeGreaterThan(r[2]) // because callMethod should have run before callMethodLowPrio

		// Clean up
		await core.destroy()

		expect(onError).toHaveBeenCalledTimes(0)
	})
})
