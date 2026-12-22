/**
 * This file contains the manifest for the config as displayed in the server-core
 * UI.
 */
import { type DeviceConfigManifest, JSONBlobStringify, type JSONSchema } from '@sofie-automation/server-core-integration'

// import {
// 	DEFAULT_MOS_TIMEOUT_TIME,
// 	DEFAULT_MOS_HEARTBEAT_INTERVAL,
// } from '@sofie-automation/shared-lib/dist/core/constants'

import ConfigSchema from './$schemas/options.json' with { type: 'json' }
import ConfigSchemaSubDevice from './$schemas/devices.json' with { type: 'json' }

export const MOS_DEVICE_CONFIG_MANIFEST: DeviceConfigManifest = {
	deviceConfigSchema: JSONBlobStringify<JSONSchema>(ConfigSchema as any),

	subdeviceManifest: {
		default: {
			displayName: 'MOS Device',
			configSchema: JSONBlobStringify<JSONSchema>(ConfigSchemaSubDevice as any),
		},
	},
}
