import {
	type DeviceConfigManifest,
	JSONBlobStringify,
	type JSONSchema,
} from '@sofie-automation/server-core-integration'

import ConfigSchema from './$schemas/options.json' with { type: 'json' }

export const LIVE_STATUS_DEVICE_CONFIG: DeviceConfigManifest = {
	deviceConfigSchema: JSONBlobStringify<JSONSchema>(ConfigSchema as any),
	subdeviceManifest: {},
}
