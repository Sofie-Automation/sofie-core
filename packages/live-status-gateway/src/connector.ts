import { CoreHandler, type CoreConfig } from './coreHandler.js'
import type { Logger } from 'winston'
import type { PeripheralDeviceId } from '@sofie-automation/shared-lib/dist/core/model/Ids'
import { LiveStatusServer } from './liveStatusServer.js'
import {
	type CertificatesConfig,
	type HealthConfig,
	HealthEndpoints,
	type IConnector,
	loadDDPTLSOptions,
	stringifyError,
} from '@sofie-automation/server-core-integration'

export interface Config {
	certificates: CertificatesConfig
	device: DeviceConfig
	core: CoreConfig
	health: HealthConfig
}

export interface DeviceConfig {
	deviceId: PeripheralDeviceId
	deviceToken: string
}
export class Connector implements IConnector {
	public initialized = false
	public initializedError: string | undefined = undefined

	private coreHandler: CoreHandler | undefined
	private _logger: Logger
	private _liveStatusServer: LiveStatusServer | undefined
	/** Set once dispose() has been called, so that an init() still in progress doesn't start anything more */
	private _disposed = false

	constructor(logger: Logger) {
		this._logger = logger
	}

	public async init(config: Config): Promise<void> {
		try {
			this._logger.info('Initializing Process...')
			const tlsOptions = loadDDPTLSOptions(this._logger, config.certificates)
			this._logger.info('Process initialized')

			this._logger.info('Initializing Core...')
			this.coreHandler = new CoreHandler(this._logger, config.device)
			new HealthEndpoints(this, this.coreHandler, config.health)

			await this.coreHandler.init(config.core, tlsOptions)
			this._logger.info('Core initialized')

			if (this._disposed) {
				this._logger.info('Shutting down, not starting the websocket server')
				return
			}

			if (!this.coreHandler.studioId) throw new Error('Device has no studioId')

			this._liveStatusServer = new LiveStatusServer(this._logger, this.coreHandler)
			await this._liveStatusServer.init()

			this._logger.info('Initialization done')
			this.initialized = true
			return
		} catch (e: any) {
			this._logger.error('Error during initialization:')
			this._logger.error(e)
			this._logger.error(e.stack)

			this.initializedError = stringifyError(e)

			try {
				if (this.coreHandler) {
					this.coreHandler.destroy().catch(this._logger.error)
				}
			} catch (e) {
				// Handle the edge case where destroy() throws synchronously:
				this._logger.error(e)
			}

			this._logger.info('Shutting down in 10 seconds!')
			setTimeout(() => {
				// eslint-disable-next-line n/no-process-exit
				process.exit(0)
			}, 10 * 1000)
			return
		}
	}

	/** Disconnect the websocket clients first, then disconnect from Core */
	public async dispose(): Promise<void> {
		this._disposed = true

		if (this._liveStatusServer) {
			this._logger.info('Closing websocket server...')
			await this._liveStatusServer.close()
		}
		if (this.coreHandler) {
			this._logger.info('Disconnecting from Core...')
			await this.coreHandler.destroy()
		}
	}
}
