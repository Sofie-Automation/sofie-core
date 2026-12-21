import { MosHandler, type MosConfig } from './mosHandler.js'
import { CoreHandler, type CoreConfig } from './coreHandler.js'
import type * as Winston from 'winston'
import {
	type PeripheralDeviceId,
	loadDDPTLSOptions,
	type CertificatesConfig,
	stringifyError,
	type HealthConfig,
	HealthEndpoints,
	type IConnector,
} from '@sofie-automation/server-core-integration'

export interface Config {
	certificates: CertificatesConfig
	device: DeviceConfig
	core: CoreConfig
	mos: MosConfig
	health: HealthConfig
}
export interface DeviceConfig {
	deviceId: PeripheralDeviceId
	deviceToken: string
}
export class Connector implements IConnector {
	public initialized = false
	public initializedError: string | undefined = undefined

	private mosHandler: MosHandler | undefined
	private coreHandler: CoreHandler | undefined
	private _config: Config | undefined
	private _logger: Winston.Logger
	/** Set once dispose() has been called, so that an init() still in progress doesn't start anything more */
	private _disposed = false

	constructor(logger: Winston.Logger) {
		this._logger = logger
	}

	async init(config: Config): Promise<void> {
		this._config = config

		try {
			this._logger.info('Initializing Process...')
			const tlsOptions = loadDDPTLSOptions(this._logger, config.certificates)
			this._logger.info('Process initialized')

			this._logger.info('Initializing Core...')
			this.coreHandler = await CoreHandler.create(
				this._logger,
				this._config.core,
				tlsOptions,
				this._config.device
			)

			if (!this.coreHandler) throw Error('coreHandler is undefined!')

			new HealthEndpoints(this, this.coreHandler, config.health)

			if (this._disposed) {
				this._logger.info('Shutting down, not initializing Mos')
				await this.coreHandler.dispose()
				return
			}

			this._logger.info('Initializing Mos...')
			// Store the handler before initializing it, so that dispose() can stop it if shutdown begins during init
			this.mosHandler = new MosHandler(this._logger)
			await this.mosHandler.init(this._config.mos, this.coreHandler)

			this._logger.info('Initialization done')
			this.initialized = true
		} catch (e: any) {
			this.initializedError = stringifyError(e)

			this._logger.error(`Error during initialization: ${stringifyError(e)}`, e.stack)

			this._logger.info('Shutting down in 10 seconds!')

			this.dispose().catch((e2) => this._logger.error(stringifyError(e2)))

			setTimeout(() => {
				// eslint-disable-next-line n/no-process-exit
				process.exit(0)
			}, 10 * 1000)
		}
	}

	async dispose(): Promise<void> {
		this._disposed = true

		if (this.mosHandler) await this.mosHandler.dispose()

		if (this.coreHandler) await this.coreHandler.dispose()
	}
}
