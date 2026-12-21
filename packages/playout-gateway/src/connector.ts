import { TSRHandler, type TSRConfig } from './tsrHandler.js'
import { CoreHandler, type CoreConfig } from './coreHandler.js'
import type { Logger } from 'winston'
import type { InfluxConfig } from './influxdb.js'
import {
	type CertificatesConfig,
	type PeripheralDeviceId,
	loadDDPTLSOptions,
	stringifyError,
	type HealthConfig,
	HealthEndpoints,
	type IConnector,
} from '@sofie-automation/server-core-integration'

export interface Config {
	certificates: CertificatesConfig
	device: DeviceConfig
	core: CoreConfig
	tsr: TSRConfig
	influx: InfluxConfig
	health: HealthConfig
}

export interface DeviceConfig {
	deviceId: PeripheralDeviceId
	deviceToken: string
}
export class Connector implements IConnector {
	public initialized = false
	public initializedError: string | undefined = undefined

	private tsrHandler: TSRHandler | undefined
	private coreHandler: CoreHandler | undefined
	private _logger: Logger
	/** Set once dispose() has been called, so that an init() still in progress doesn't start anything more */
	private _disposed = false

	constructor(logger: Logger) {
		this._logger = logger
	}

	public async init(config: Config): Promise<void> {
		try {
			this._logger.info('Initializing Certificates...')
			const tlsOptions = loadDDPTLSOptions(this._logger, config.certificates)
			this._logger.info('Certificates initialized')

			this._logger.info('Initializing Core...')
			this.coreHandler = new CoreHandler(this._logger, config.device)
			new HealthEndpoints(this, this.coreHandler, config.health)

			await this.coreHandler.init(config.core, tlsOptions)
			this._logger.info('Core initialized')

			if (this._disposed) {
				this._logger.info('Shutting down, not initializing TSR')
				return
			}

			this._logger.info('Initializing TSR...')
			this.tsrHandler = new TSRHandler(this._logger)
			await this.tsrHandler.init(config.tsr, this.coreHandler)
			this._logger.info('TSR initialized')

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
				if (this.tsrHandler) {
					this.tsrHandler.destroy().catch(this._logger.error)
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

	/** Shut down the devices first, then disconnect from Core */
	public async dispose(): Promise<void> {
		this._disposed = true

		if (this.tsrHandler) {
			this._logger.info('Shutting down TSR devices...')
			// Resolves once TSR has finished terminating the devices
			await this.tsrHandler.destroy()
		}
		if (this.coreHandler) {
			this._logger.info('Disconnecting from Core...')
			await this.coreHandler.destroy()
		}
	}
}
