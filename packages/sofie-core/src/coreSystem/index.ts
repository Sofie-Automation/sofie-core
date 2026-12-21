import {
	SYSTEM_ID,
	GENESIS_SYSTEM_VERSION,
	type ICoreSystem,
} from '@sofie-automation/meteor-lib/dist/collections/CoreSystem'
import { parseVersion } from '../systemStatus/semverUtils.js'
import { getCurrentTime } from '../lib/lib.js'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import {
	DEFAULT_MAXIMUM_DATA_AGE,
	DEFAULT_CONFIRM_KEY_CODE,
	DEFAULT_POISON_KEY,
} from '@sofie-automation/shared-lib/dist/core/constants'
import { prepareMigration, runMigrationFromTrusted } from '../migration/databaseMigration.js'
import { Blueprints, CoreSystem } from '../collections/index.js'
import { getEnvLogLevel, logger, LogLevel, setLogLevel } from '../logging.js'
import { startAgent } from '../api/profiler/apm.js'
import { profiler } from '../api/profiler/index.js'
import { type ICoreSystemSettings, TMP_TSR_VERSION } from '@sofie-automation/blueprints-integration'
import { getDevDataPath, isInDevelopmentMode, isInTestMode } from '../lib.js'
import path from 'path'
import { checkDatabaseVersions } from './checkDatabaseVersions.js'
import PLazy from 'p-lazy'
import { getCoreSystemAsync, getCoreSystemSettings } from './collection.js'
import { wrapDefaultObject } from '@sofie-automation/corelib/dist/settings/objectWithOverrides'
import { SofieError } from '@sofie-automation/corelib/dist/error'
import packageJson from '../../package.json' with { type: 'json' }
import mosPkgJson from '@mos-connection/helper/package.json' with { type: 'json' }
import superTimelinePkgJson from 'superfly-timeline/package.json' with { type: 'json' }

/** `versionExtended` is only present in builds, where it is added by scripts/generate-version-file.mjs */
export const PackageInfo: { version: string; versionExtended?: string } = packageJson

/** Get the store path used to be used for storing snapshots  */
export function getSystemStorePath(): string {
	if (isInTestMode()) {
		// Override the variable when running tests
		return '/dev/null'
	}

	const storePath = process.env.SOFIE_STORE_PATH
	if (storePath) return path.resolve(storePath)

	if (isInDevelopmentMode()) {
		// For development, fallback to inside the dev-data folder
		return getDevDataPath('sofie-store')
	}

	throw new SofieError(500, 'SOFIE_STORE_PATH must be defined to launch Sofie')
}

export async function initializeCoreSystem(): Promise<ICoreSystem> {
	const system = await getCoreSystemAsync()
	if (!system) {
		// At this point, we probably have a system that is as fresh as it gets

		const version = parseVersion(GENESIS_SYSTEM_VERSION)
		const system: ICoreSystem = {
			_id: SYSTEM_ID,
			created: getCurrentTime(),
			modified: getCurrentTime(),
			version: version,
			previousVersion: null,
			serviceMessages: {},
			settingsWithOverrides: wrapDefaultObject<ICoreSystemSettings>({
				cron: {
					casparCGRestart: {
						enabled: true,
					},
					storeRundownSnapshots: {
						enabled: false,
					},
				},
				systemInfo: {
					message: '',
					enabled: false,
				},
				apm: {
					enabled: false,
					transactionSampleRate: -1,
				},
				support: {
					panelHtml: '',
				},
				evaluationsMessage: {
					enabled: false,
					heading: '',
					message: '',
				},
				maximumDataAge: DEFAULT_MAXIMUM_DATA_AGE,
				confirmKeyCode: DEFAULT_CONFIRM_KEY_CODE,
				poisonKey: DEFAULT_POISON_KEY,
			}),
			lastBlueprintConfig: undefined,
		}
		await CoreSystem.insertAsync(system)

		if (!isInTestMode()) {
			// Check what migration has to provide:
			const migration = await prepareMigration(true)
			if (migration.migrationNeeded && migration.chunks.length <= 1) {
				// Since we've determined that the migration can be done automatically, and we have a fresh system, just do the migration automatically:
				await runMigrationFromTrusted(migration.chunks, migration.hash)
			}
		}

		return system
	}

	return system
}

function onCoreSystemChanged(doc: ICoreSystem): void {
	checkDatabaseVersions()
	try {
		updateLoggerLevel(doc, false)
	} catch (e) {
		logger.error(`Failed to update logger level: ${stringifyError(e)}`)
	}
}

export const RelevantSystemVersions = PLazy.from(async () => {
	const versions: { [name: string]: string } = {}

	versions['@mos-connection/helper'] = mosPkgJson.version
	versions['superfly-timeline'] = superTimelinePkgJson.version
	versions['core'] = PackageInfo.versionExtended || PackageInfo.version // package version
	versions['timeline-state-resolver-types'] = TMP_TSR_VERSION

	return versions
})

export function startApmInstrumenting(system: ICoreSystem): void {
	if (isInTestMode()) {
		return
	}

	// attempt init elastic APM
	const { APM_HOST, APM_SECRET, KIBANA_INDEX, APP_HOST } = process.env

	const apm = getCoreSystemSettings(system)?.apm

	if (APM_HOST && apm) {
		logger.info(`APM agent starting up`)
		startAgent({
			serviceName: KIBANA_INDEX || 'tv-automation-server-core',
			hostname: APP_HOST,
			serverUrl: APM_HOST,
			secretToken: APM_SECRET,
			active: apm.enabled,
			transactionSampleRate: apm.transactionSampleRate,
		})
		profiler.setActive(apm.enabled || false)
	} else {
		logger.info(`APM agent inactive`)
		startAgent({
			serviceName: 'tv-automation-server-core',
			active: false,
		})
	}
}
export function updateLoggerLevel(coreSystem: ICoreSystem, startup: boolean): void {
	if (isInTestMode()) return // ignore this when running in tests

	if (coreSystem) {
		setLogLevel(getCoreSystemSettings(coreSystem)?.logLevel ?? getEnvLogLevel() ?? LogLevel.SILLY, startup)
	} else {
		logger.error('updateLoggerLevel: CoreSystem not found')
	}
}

export async function setupSystemStatusObservers(): Promise<void> {
	// Monitor database changes:
	await CoreSystem.observe(SYSTEM_ID, {
		added: onCoreSystemChanged,
		changed: onCoreSystemChanged,
		removed: onCoreSystemChanged,
	})

	const observeBlueprintChanges = () => {
		checkDatabaseVersions()
	}

	await Blueprints.observeChanges(
		{},
		{
			added: observeBlueprintChanges,
			changed: observeBlueprintChanges,
			removed: observeBlueprintChanges,
		},
		{ projection: { code: 0 } }
	)

	checkDatabaseVersions()
}
