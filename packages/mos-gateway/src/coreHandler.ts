import {
	CoreConnection,
	type CoreOptions,
	type DDPConnectorOptions,
	type DDPTLSOptions,
	type Observer,
	PeripheralDeviceAPI,
	type PeripheralDeviceCommand,
	protectString,
	StatusCode,
	stringifyError,
	PeripheralDevicePubSub,
	PeripheralDevicePubSubCollectionsNames,
	type ICoreHandler,
	KubernetesRestarter,
} from '@sofie-automation/server-core-integration'
import type * as Winston from 'winston'

import type { IMOSDevice } from '@mos-connection/connector'
import type { MosHandler } from './mosHandler.js'
import type { DeviceConfig } from './connector.js'
import { MOS_DEVICE_CONFIG_MANIFEST } from './configManifest.js'
import { getVersions } from './versions.js'
import { CoreMosDeviceHandler, type CoreMosDeviceHandlerOptions } from './CoreMosDeviceHandler.js'
import type { PeripheralDeviceCommandId, PeripheralDeviceId } from '@sofie-automation/shared-lib/dist/core/model/Ids'

export interface CoreConfig {
	host: string
	port: number
	watchdog: boolean
}
/**
 * Represents a connection between mos-integration and Core
 */
export class CoreHandler implements ICoreHandler {
	core: CoreConnection | undefined
	logger: Winston.Logger
	public _observers: Array<Observer<any>> = []
	private _deviceOptions: DeviceConfig
	private _coreMosHandlers: Array<CoreMosDeviceHandler> = []
	private _onConnected?: () => any
	private _isInitialized = false
	private _isDestroyed = false
	private _executedFunctions = new Set<PeripheralDeviceCommandId>()
	private _coreConfig?: CoreConfig
	private _k8sRestarter?: KubernetesRestarter

	public get connectedToCore(): boolean {
		return !!this.core && this.core.connected
	}

	public static async create(
		logger: Winston.Logger,
		config: CoreConfig,
		tlsOptions: DDPTLSOptions,
		deviceOptions: DeviceConfig
	): Promise<CoreHandler> {
		const handler = new CoreHandler(logger, deviceOptions)
		await handler.init(config, tlsOptions)
		return handler
	}

	private constructor(logger: Winston.Logger, deviceOptions: DeviceConfig) {
		this.logger = logger
		this._deviceOptions = deviceOptions
		if (KubernetesRestarter.canUseK8sRestarter()) {
			this._k8sRestarter = new KubernetesRestarter(this.logger, 'sofie-mos-gateway')
		}
	}

	private async init(config: CoreConfig, tlsOptions: DDPTLSOptions): Promise<void> {
		// this.logger.info('========')
		this._coreConfig = config
		this.core = new CoreConnection(this.getCoreConnectionOptions())

		this.core.onConnected(() => {
			this.logger.info('Core Connected!')
			if (this._isInitialized) this.onConnectionRestored()
		})
		this.core.onDisconnected(() => {
			this.logger.info('Core Disconnected!')
		})
		this.core.onError((err) => {
			this.logger.error('Core Error: ' + (typeof err === 'string' ? err : err.message || err.toString()))
		})

		const ddpConfig: DDPConnectorOptions = {
			host: config.host,
			port: config.port,
			tlsOpts: tlsOptions,
		}
		await this.core.init(ddpConfig)

		await this.setupSubscriptionsAndObservers()

		this._isInitialized = true

		await this.updateCoreStatus()
	}
	getCoreStatus(): PeripheralDeviceAPI.PeripheralDeviceStatusObject {
		let statusCode = StatusCode.GOOD
		const statusDetails: Array<{ message: string }> = []

		if (!this._isInitialized) {
			statusCode = StatusCode.BAD
			statusDetails.push({ message: 'Starting up...' })
		}
		if (this._isDestroyed) {
			statusCode = StatusCode.FATAL
			statusDetails.push({ message: 'Shut down' })
		}
		return {
			statusCode,
			statusDetails,
		}
	}
	async updateCoreStatus(): Promise<void> {
		if (!this.core) throw Error('core is undefined!')

		await this.core.setStatus(this.getCoreStatus())
	}

	async dispose(): Promise<void> {
		this._isDestroyed = true
		if (!this.core) {
			throw Error('core is undefined!')
		}

		// Status updates are queued until connected, so skip it rather than waiting for a connection that may never come
		if (this.core.connected) await this.updateCoreStatus()

		await Promise.all(
			this._coreMosHandlers.map(async (cmh: CoreMosDeviceHandler) => {
				return cmh.dispose()
			})
		)

		if (!this.core) {
			throw Error('core is undefined!')
		}

		await this.core.destroy()
	}
	private getCoreConnectionOptions(): CoreOptions {
		if (!this._deviceOptions.deviceId) {
			// this.logger.warn('DeviceId not set, using a temporary random id!')
			throw new Error('DeviceId is not set!')
		}

		const options: CoreOptions = {
			deviceId: protectString<PeripheralDeviceId>(this._deviceOptions.deviceId + 'MosCoreParent'),
			deviceToken: this._deviceOptions.deviceToken,

			deviceCategory: PeripheralDeviceAPI.PeripheralDeviceCategory.INGEST,
			deviceType: PeripheralDeviceAPI.PeripheralDeviceType.MOS,

			deviceName: 'MOS gateway',
			watchDog: this._coreConfig ? this._coreConfig.watchdog : true,

			configManifest: MOS_DEVICE_CONFIG_MANIFEST,

			versions: getVersions(this.logger),

			documentationUrl: 'https://github.com/Sofie-Automation/sofie-core',
		}

		if (!options.deviceToken) {
			this.logger.warn('Token not set, only id! This might be unsecure!')
			options.deviceToken = 'unsecureToken'
		}

		return options
	}
	async registerMosDevice(
		mosDevice: IMOSDevice,
		mosHandler: MosHandler,
		deviceOptions: CoreMosDeviceHandlerOptions
	): Promise<CoreMosDeviceHandler> {
		this.logger.info('registerMosDevice -------------')
		const coreMos = new CoreMosDeviceHandler(this, mosDevice, mosHandler, deviceOptions)

		this._coreMosHandlers.push(coreMos)
		return coreMos.init().then(() => {
			this.logger.info('registerMosDevice done!')
			return coreMos
		})
	}
	async unRegisterMosDevice(mosDevice: IMOSDevice): Promise<void> {
		let foundI = -1
		for (let i = 0; i < this._coreMosHandlers.length; i++) {
			const cmh = this._coreMosHandlers[i]
			if (
				cmh._mosDevice.idPrimary === mosDevice.idPrimary ||
				cmh._mosDevice.idSecondary === mosDevice.idSecondary
			) {
				foundI = i
				break
			}
		}
		const coreMosHandler = this._coreMosHandlers[foundI]
		if (coreMosHandler) {
			this._coreMosHandlers.splice(foundI, 1)
			await coreMosHandler.dispose('removeSubDevice')
		}
	}
	onConnectionRestored(): void {
		if (this._onConnected) this._onConnected()
	}
	onConnected(fcn: () => any): void {
		this._onConnected = fcn
	}
	async setupSubscriptionsAndObservers(): Promise<void> {
		// console.log('setupObservers', this.core.deviceId)
		if (this._observers.length) {
			this.logger.info('Core: Clearing observers..')
			this._observers.forEach((obs) => {
				obs.stop()
			})
			this._observers = []
		}

		if (!this.core) {
			throw Error('core is undefined!')
		}

		this.logger.info('Core: Setting up subscriptions for ' + this.core.deviceId + '..')
		await Promise.all([
			this.core.autoSubscribe(PeripheralDevicePubSub.peripheralDeviceForDevice, this.core.deviceId),
			this.core.autoSubscribe(PeripheralDevicePubSub.peripheralDeviceCommands, this.core.deviceId),
		])

		this.setupObserverForPeripheralDeviceCommands(this)
	}
	executeFunction(cmd: PeripheralDeviceCommand, fcnObject: CoreHandler | CoreMosDeviceHandler): void {
		if (cmd) {
			if (this._executedFunctions.has(cmd._id)) return // prevent it from running multiple times
			this.logger.debug(
				`Executing function "${cmd.functionName || cmd.actionId || ''}", args: ${JSON.stringify(cmd.args)}`
			)

			this._executedFunctions.add(cmd._id)
			// console.log('executeFunction', cmd)
			const cb = (errStr: string | null, res?: any) => {
				// console.log('cb', err, res)
				if (errStr) {
					this.logger.error(`executeFunction error: ${errStr}`)
				}

				if (!fcnObject.core) {
					throw Error('fcnObject.core is undefined!')
				}

				fcnObject.core.coreMethods
					.functionReply(cmd._id, errStr, res)
					.then(() => {
						// console.log('cb done')
					})
					.catch((e) => {
						this.logger.error(stringifyError(e))
					})
			}
			// eslint-disable-next-line @typescript-eslint/ban-ts-comment
			// @ts-ignore
			const fcn = fcnObject[cmd.functionName]
			try {
				if (!fcn) throw Error('Function "' + cmd.functionName + '" not found!')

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
	setupObserverForPeripheralDeviceCommands(functionObject: CoreMosDeviceHandler | CoreHandler): void {
		if (!functionObject.core) {
			throw Error('functionObject.core is undefined!')
		}

		const observer = functionObject.core.observe(PeripheralDevicePubSubCollectionsNames.peripheralDeviceCommands)
		functionObject._observers.push(observer)
		const addedChangedCommand = (id: PeripheralDeviceCommandId) => {
			if (!functionObject.core) {
				throw Error('functionObject.core is undefined!')
			}

			const cmds = functionObject.core.getCollection(
				PeripheralDevicePubSubCollectionsNames.peripheralDeviceCommands
			)
			if (!cmds) throw Error('"peripheralDeviceCommands" collection not found!')
			const cmd = cmds.findOne(id)
			if (!cmd) throw Error(`PeripheralCommand "${id}" not found!`)
			// console.log('addedChangedCommand', id)
			if (cmd.deviceId === functionObject.core.deviceId) {
				this.executeFunction(cmd, functionObject)
			} else {
				// console.log('not mine', cmd.deviceId, this.core.deviceId)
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
		// any should be PeripheralDeviceCommand
		cmds.find({}).forEach((cmd) => {
			if (!functionObject.core) {
				throw Error('functionObject.core is undefined!')
			}
			if (cmd.deviceId === functionObject.core.deviceId) {
				this.executeFunction(cmd, functionObject)
			}
		})
	}
	async killProcess(): Promise<boolean> {
		this.logger.debug('KillProcess command received for mos-gateway')
		if (this._k8sRestarter) {
			this.logger.debug('Running on kubernetes was true, restarting deployment')
			await this._k8sRestarter.restartKube()
			return true
		} else {
			this.logger.debug('killing process in 1000ms!')
			setTimeout(() => {
				// eslint-disable-next-line n/no-process-exit
				process.exit(0)
			}, 1000)
			return true
		}
	}
	pingResponse(message: string): true {
		if (!this.core) {
			throw Error('core is undefined!')
		}
		this.core.setPingResponse(message)
		return true
	}
	getSnapshot(): any {
		this.logger.info('getSnapshot')
		return {} // TODO: send some snapshot data?
	}
}
