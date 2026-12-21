import {
	type CollectionDocCheck,
	CoreConnection,
	type CoreOptions,
	type DDPConnectorOptions,
	type DDPTLSOptions,
	type ICoreHandler,
	type Observer,
	PeripheralDevicePubSub,
	type PeripheralDevicePubSubCollections,
	PeripheralDevicePubSubCollectionsNames,
	type PeripheralDevicePubSubTypes,
	type SubscriptionId,
	stringifyError,
	type ParametersOfFunctionOrNever,
	KubernetesRestarter,
	type PeripheralDeviceId,
} from '@sofie-automation/server-core-integration'
import type { DeviceConfig } from './connector.js'
import type { Logger } from 'winston'
import { LIVE_STATUS_DEVICE_CONFIG } from './configManifest.js'
import {
	PeripheralDeviceCategory,
	PeripheralDeviceType,
	type PeripheralDeviceStatusObject,
} from '@sofie-automation/shared-lib/dist/peripheralDevice/peripheralDeviceAPI'
import { protectString } from '@sofie-automation/shared-lib/dist/lib/protectedString'
import type { PeripheralDeviceCommandId, StudioId } from '@sofie-automation/shared-lib/dist/core/model/Ids'
import { StatusCode } from '@sofie-automation/shared-lib/dist/lib/status'
import type { PeripheralDeviceCommand } from '@sofie-automation/shared-lib/dist/core/model/PeripheralDeviceCommand'
import type { LiveStatusGatewayConfig } from '@sofie-automation/shared-lib/dist/generated/LiveStatusGatewayOptionsTypes'
import type { CorelibPubSubTypes, CorelibPubSubCollections } from '@sofie-automation/corelib/dist/pubsub'
import packageInfo from '../package.json' with { type: 'json' }

export interface CoreConfig {
	host: string
	port: number
	watchdog: boolean
}

/**
 * Represents a connection between the Gateway and Core
 */
export class CoreHandler implements ICoreHandler {
	core!: CoreConnection<
		CorelibPubSubTypes & PeripheralDevicePubSubTypes,
		CorelibPubSubCollections & PeripheralDevicePubSubCollections
	>
	logger: Logger
	public _observers: Array<any> = []
	public deviceSettings: LiveStatusGatewayConfig = {}

	private _deviceOptions: DeviceConfig
	private _executedFunctions = new Set<PeripheralDeviceCommandId>()
	private _coreConfig?: CoreConfig

	private _studioId: StudioId | undefined

	private _statusInitialized = false
	private _statusDestroyed = false

	public get connectedToCore(): boolean {
		return this.core && this.core.connected
	}
	private _k8sRestarter?: KubernetesRestarter

	constructor(logger: Logger, deviceOptions: DeviceConfig) {
		this.logger = logger
		this._deviceOptions = deviceOptions
		if (KubernetesRestarter.canUseK8sRestarter()) {
			this._k8sRestarter = new KubernetesRestarter(this.logger, 'sofie-live-status-gateway')
		}
	}

	async init(config: CoreConfig, tlsOptions: DDPTLSOptions): Promise<void> {
		this._statusInitialized = false
		this._coreConfig = config

		this.core = new CoreConnection<CorelibPubSubTypes & PeripheralDevicePubSubTypes>(
			this.getCoreConnectionOptions()
		)

		this.core.onConnected(() => {
			this.logger.info('Core Connected!')
			this.setupObserversAndSubscriptions().catch((e) => {
				this.logger.error('Core Error during setupObserversAndSubscriptions:', e)
			})
		})
		this.core.onDisconnected(() => {
			this.logger.warn('Core Disconnected!')
		})
		this.core.onError((err) => {
			this.logger.error('Core Error: ' + (typeof err === 'string' ? err : err.message || err.toString() || err))
		})

		const ddpConfig: DDPConnectorOptions = {
			host: config.host,
			port: config.port,
			tlsOpts: tlsOptions,
		}

		await this.core.init(ddpConfig)
		await this.updateCoreStatus()

		this.logger.info('Core id: ' + this.core.deviceId)
		await this.setupObserversAndSubscriptions()

		this._statusInitialized = true
		await this.updateCoreStatus()
	}

	async setupSubscription<Key extends keyof CorelibPubSubTypes>(
		collection: Key,
		...params: ParametersOfFunctionOrNever<CorelibPubSubTypes[Key]>
	): Promise<SubscriptionId> {
		this.logger.debug(`Core: Set up subscription for '${collection}'`)
		const subscriptionId = await this.core.autoSubscribe(collection, ...params)
		this.logger.debug(`Core: Subscription for '${collection}' set up with id ${subscriptionId}`)
		return subscriptionId
	}

	unsubscribe(subscriptionId: SubscriptionId): void {
		this.logger.debug(`Core: Unsubscribing id '${subscriptionId}'`)
		this.core.unsubscribe(subscriptionId)
	}

	setupObserver<K extends keyof (CorelibPubSubCollections & PeripheralDevicePubSubCollections)>(
		collection: K
	): Observer<CollectionDocCheck<(CorelibPubSubCollections & PeripheralDevicePubSubCollections)[K]>> {
		return this.core.observe(collection)
	}

	async setupObserversAndSubscriptions(): Promise<void> {
		this.logger.info('Core: Setting up subscriptions..')
		this.logger.info('DeviceId: ' + this.core.deviceId)

		await Promise.all([
			this.core.autoSubscribe(PeripheralDevicePubSub.peripheralDeviceForDevice, this.core.deviceId),
			this.core.autoSubscribe(PeripheralDevicePubSub.peripheralDeviceCommands, this.core.deviceId),
		])
		this.logger.info('Core: Subscriptions are set up!')
		if (this._observers.length) {
			this.logger.info('CoreMos: Clearing observers..')
			this._observers.forEach((obs) => {
				obs.stop()
			})
			this._observers = []
		}
		// setup observers
		const observer = this.core.observe(PeripheralDevicePubSubCollectionsNames.peripheralDeviceForDevice)
		observer.added = () => this.onDeviceChanged()
		observer.changed = () => this.onDeviceChanged()
		this.onDeviceChanged() // set initial settings
		this.setupObserverForPeripheralDeviceCommands(this)
	}
	async destroy(): Promise<void> {
		this._statusDestroyed = true
		// core is unset if init() failed early
		if (!this.core) return
		// Status updates are queued until connected, so skip it rather than waiting for a connection that may never come
		if (this.core.connected) await this.updateCoreStatus()
		await this.core.destroy()
	}
	private getCoreConnectionOptions(): CoreOptions {
		if (!this._deviceOptions.deviceId) {
			throw new Error('DeviceId is not set!')
		}

		const options: CoreOptions = {
			deviceId: protectString<PeripheralDeviceId>(this._deviceOptions.deviceId + 'LiveStatusGateway'),
			deviceToken: this._deviceOptions.deviceToken,

			deviceCategory: PeripheralDeviceCategory.LIVE_STATUS,
			deviceType: PeripheralDeviceType.LIVE_STATUS,

			deviceName: 'Live Status Gateway',
			watchDog: this._coreConfig ? this._coreConfig.watchdog : true,

			configManifest: LIVE_STATUS_DEVICE_CONFIG,
			documentationUrl: `https://sofie-automation.github.io/sofie-core/`,

			versions: this._getVersions(),
		}

		if (!options.deviceToken) {
			this.logger.warn('Token not set, only id! This might be unsecure!')
			options.deviceToken = 'unsecureToken'
		}

		return options
	}

	onDeviceChanged(): void {
		const col = this.core.getCollection(PeripheralDevicePubSubCollectionsNames.peripheralDeviceForDevice)
		if (!col) throw new Error('collection "peripheralDeviceForDevice" not found!')

		const device = col.findOne(this.core.deviceId)
		if (!device) {
			throw new Error(`No "peripheralDeviceForDevice" with id "${this.core.deviceId}" found!`)
		}

		this.deviceSettings = device.deviceSettings || {}
		const logLevel = this.deviceSettings['debugLogging'] ? 'debug' : 'info'
		if (logLevel !== this.logger.level) {
			this.logger.level = logLevel

			for (const transport of this.logger.transports) {
				transport.level = logLevel
			}

			this.logger.info('Loglevel: ' + this.logger.level)
		}

		const studioId = device.studioId
		if (studioId === undefined) {
			throw new Error(`Live status gateway must be attached to a studio`)
		}

		if (studioId !== this._studioId) {
			this._studioId = studioId
		}
	}

	get logDebug(): boolean {
		return !!this.deviceSettings['debugLogging']
	}

	get coreConnection(): CoreConnection {
		return this.core
	}

	get studioId(): StudioId | undefined {
		return this._studioId
	}

	executeFunction(cmd: PeripheralDeviceCommand, fcnObject: CoreHandler): void {
		if (cmd) {
			if (this._executedFunctions.has(cmd._id)) return // prevent it from running multiple times

			// Ignore specific commands, to reduce noise:
			if (cmd.functionName !== 'getDebugStates') {
				this.logger.debug(`Executing function "${cmd.functionName}", args: ${JSON.stringify(cmd.args)}`)
			}

			this._executedFunctions.add(cmd._id)
			const cb = (errStr: string | null, res?: any) => {
				if (errStr) {
					this.logger.error(`executeFunction error: ${errStr}`)
				}
				fcnObject.core.coreMethods.functionReply(cmd._id, errStr, res).catch((e) => {
					this.logger.error(e)
				})
			}
			// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
			const fcn: Function = fcnObject[cmd.functionName as keyof CoreHandler] as Function
			try {
				if (!fcn) throw Error(`Function "${cmd.functionName}" not found on device "${cmd.deviceId}"!`)

				Promise.resolve(fcn.apply(fcnObject, cmd.args))
					.then((result) => {
						cb(null, result)
					})
					.catch((e) => {
						cb(stringifyError(e), null)
					})
			} catch (e: any) {
				cb(stringifyError(e), null)
			}
		}
	}
	retireExecuteFunction(cmdId: PeripheralDeviceCommandId): void {
		this._executedFunctions.delete(cmdId)
	}
	setupObserverForPeripheralDeviceCommands(functionObject: CoreHandler): void {
		const observer = functionObject.core.observe(PeripheralDevicePubSubCollectionsNames.peripheralDeviceCommands)
		functionObject._observers.push(observer)
		const addedChangedCommand = (id: PeripheralDeviceCommandId) => {
			const cmds = functionObject.core.getCollection(
				PeripheralDevicePubSubCollectionsNames.peripheralDeviceCommands
			)
			if (!cmds) throw Error('"peripheralDeviceCommands" collection not found!')
			const cmd = cmds.findOne(id)
			if (!cmd) throw Error('PeripheralCommand "' + id + '" not found!')

			if (cmd.deviceId === functionObject.core.deviceId) {
				this.executeFunction(cmd, functionObject)
			}
		}
		observer.added = (id) => {
			addedChangedCommand(id)
		}
		observer.changed = (id) => {
			addedChangedCommand(id)
		}
		observer.removed = (id) => {
			this.retireExecuteFunction(id)
		}
		const cmds = functionObject.core.getCollection(PeripheralDevicePubSubCollectionsNames.peripheralDeviceCommands)
		if (!cmds) throw Error('"peripheralDeviceCommands" collection not found!')
		cmds.find({}).forEach((cmd) => {
			if (cmd.deviceId === functionObject.core.deviceId) {
				this.executeFunction(cmd, functionObject)
			}
		})
	}
	async killProcess(): Promise<boolean> {
		this.logger.info('KillProcess command received for live-status-gateway')
		if (this._k8sRestarter) {
			this.logger.info('Running on kubernetes was true, restarting deployment')
			await this._k8sRestarter.restartKube()
			return true
		} else {
			this.logger.info('killing process in 1000ms!')
			setTimeout(() => {
				// eslint-disable-next-line n/no-process-exit
				process.exit(0)
			}, 1000)
			return true
		}
	}
	pingResponse(message: string): void {
		this.core.setPingResponse(message)
	}
	getSnapshot(): any {
		this.logger.info('getSnapshot')
		return {}
	}
	getDevicesInfo(): any {
		this.logger.info('getDevicesInfo')
		return []
	}
	getCoreStatus(): PeripheralDeviceStatusObject {
		let statusCode = StatusCode.GOOD
		const statusDetails: Array<{ message: string }> = []

		if (!this._statusInitialized) {
			statusCode = StatusCode.BAD
			statusDetails.push({ message: 'Starting up...' })
		}
		if (this._statusDestroyed) {
			statusCode = StatusCode.BAD
			statusDetails.push({ message: 'Shut down' })
		}
		return {
			statusCode,
			statusDetails,
		}
	}
	async updateCoreStatus(): Promise<any> {
		return this.core.setStatus(this.getCoreStatus())
	}
	private _getVersions() {
		const versions: { [packageName: string]: string } = {}

		if (packageInfo.version) versions['_process'] = packageInfo.version

		return versions
	}
}
