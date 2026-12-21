import { logger } from '../../logging.js'
import { Blueprints, CoreSystem } from '../../collections/index.js'
import {
	BlueprintManifestType,
	type BlueprintResultApplySystemConfig,
	type IBlueprintTriggeredActions,
	type SystemBlueprintManifest,
} from '@sofie-automation/blueprints-integration'
import { evalBlueprint } from '../../api/blueprints/cache.js'
import { CoreSystemApplyConfigContext } from './context.js'
import { updateTriggeredActionsForShowStyleBaseId } from './lib.js'
import type { CoreSystemId, BlueprintId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { DEFAULT_CORE_TRIGGERS } from './defaultSystemActionTriggers.js'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import type { ICoreSystemSettings } from '@sofie-automation/shared-lib/dist/core/model/CoreSystemSettings'
import {
	DEFAULT_MAXIMUM_DATA_AGE,
	DEFAULT_CONFIRM_KEY_CODE,
	DEFAULT_POISON_KEY,
} from '@sofie-automation/shared-lib/dist/core/constants'
import { SofieError } from '@sofie-automation/corelib/dist/error'

export async function runUpgradeForCoreSystem(coreSystemId: CoreSystemId): Promise<void> {
	logger.info(`Running upgrade for CoreSystem`)

	const { coreSystem, blueprint, blueprintManifest } = await loadCoreSystemAndBlueprint(coreSystemId)

	let result: BlueprintResultApplySystemConfig

	if (blueprintManifest && typeof blueprintManifest.applyConfig === 'function') {
		const blueprintContext = new CoreSystemApplyConfigContext(
			'applyConfig',
			`coreSystem:${coreSystem._id},blueprint:${blueprint.blueprintId}`
		)

		result = blueprintManifest.applyConfig(blueprintContext)
	} else {
		// Ensure some defaults are populated when no blueprint method is present
		result = generateDefaultSystemConfig()
	}

	const defaultSettings = generateDefaultSystemConfig().settings
	const coreSystemSettings: ICoreSystemSettings = {
		...result.settings,
		// Older blueprints may not provide these. They must exist for overrides of their properties to be applied
		systemInfo: result.settings.systemInfo ?? defaultSettings.systemInfo,
		apm: result.settings.apm ?? defaultSettings.apm,
	}

	await CoreSystem.updateAsync(coreSystemId, {
		$set: {
			'settingsWithOverrides.defaults': coreSystemSettings,
			lastBlueprintConfig: {
				blueprintHash: blueprint?.blueprintHash ?? 'default',
				blueprintId: blueprint?._id ?? protectString<BlueprintId>('default'),
				blueprintConfigPresetId: undefined,
				config: {},
			},
		},
	})

	await updateTriggeredActionsForShowStyleBaseId(null, result.triggeredActions)
}

async function loadCoreSystemAndBlueprint(coreSystemId: CoreSystemId) {
	const coreSystem = await CoreSystem.findOneAsync(coreSystemId)
	if (!coreSystem) throw new SofieError(404, `CoreSystem "${coreSystemId}" not found!`)

	if (!coreSystem.blueprintId) {
		// No blueprint is valid
		return {
			coreSystem,
			blueprint: undefined,
			blueprintHash: undefined,
		}
	}

	// if (!showStyleBase.blueprintConfigPresetId) throw new SofieError(500, 'ShowStyleBase is missing config preset')

	const blueprint = await Blueprints.findOneAsync({
		_id: coreSystem.blueprintId,
		blueprintType: BlueprintManifestType.SYSTEM,
	})
	if (!blueprint) throw new SofieError(404, `Blueprint "${coreSystem.blueprintId}" not found!`)

	if (!blueprint.blueprintHash) throw new SofieError(500, 'Blueprint is not valid')

	const blueprintManifest = evalBlueprint(blueprint) as SystemBlueprintManifest

	return {
		coreSystem,
		blueprint,
		blueprintManifest,
	}
}

function generateDefaultSystemConfig(): BlueprintResultApplySystemConfig & { settings: ICoreSystemSettings } {
	return {
		settings: {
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
		},
		triggeredActions: Object.values<IBlueprintTriggeredActions>(DEFAULT_CORE_TRIGGERS),
	}
}
