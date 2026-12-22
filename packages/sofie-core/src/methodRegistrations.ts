import type { IMeteorCall } from '@sofie-automation/meteor-lib/dist/api/methods'
import { BlueprintAPIMethods } from '@sofie-automation/meteor-lib/dist/api/blueprint'
import { ClientAPIMethods } from '@sofie-automation/meteor-lib/dist/api/client'
import { ExternalMessageQueueAPIMethods } from '@sofie-automation/meteor-lib/dist/api/ExternalMessageQueue'
import { MigrationAPIMethods } from '@sofie-automation/meteor-lib/dist/api/migration'
import { PlayoutAPIMethods } from '@sofie-automation/meteor-lib/dist/api/playout'
import { RundownAPIMethods } from '@sofie-automation/meteor-lib/dist/api/rundown'
import { RundownLayoutsAPIMethods } from '@sofie-automation/meteor-lib/dist/api/rundownLayouts'
import { SnapshotAPIMethods } from '@sofie-automation/meteor-lib/dist/api/shapshot'
import { ShowStylesAPIMethods } from '@sofie-automation/meteor-lib/dist/api/showStyles'
import { TriggeredActionsAPIMethods } from '@sofie-automation/meteor-lib/dist/api/triggeredActions'
import { StudiosAPIMethods } from '@sofie-automation/meteor-lib/dist/api/studios'
import { SystemStatusAPIMethods } from '@sofie-automation/meteor-lib/dist/api/systemStatus'
import { UserAPIMethods } from '@sofie-automation/meteor-lib/dist/api/user'
import { UserActionAPIMethods } from '@sofie-automation/meteor-lib/dist/api/userActions'
import { SystemAPIMethods } from '@sofie-automation/meteor-lib/dist/api/system'
import { MongoAPIMethods } from '@sofie-automation/meteor-lib/dist/api/mongo'
import { PeripheralDeviceAPIMethods } from '@sofie-automation/shared-lib/dist/peripheralDevice/methodsAPI'

import { ServerBlueprintAPI } from './api/blueprints/api.js'
import { ServerClientAPIClass } from './api/client.js'
import { ServerExternalMessageQueueAPI } from './api/ExternalMessageQueue.js'
import { ServerMigrationAPI } from './migration/api.js'
import { ServerPeripheralDeviceAPIClass } from './api/peripheralDevice.js'
import { ServerPlayoutAPIClass } from './api/playout/api.js'
import { ServerRundownAPIClass } from './api/rundown.js'
import { ServerRundownLayoutsAPI } from './api/rundownLayouts.js'
import { ServerSnapshotAPI } from './api/snapshot.js'
import { ServerShowStylesAPI } from './api/showStyles.js'
import { ServerTriggeredActionsAPI } from './api/triggeredActions.js'
import { ServerStudiosAPI } from './api/studio/api.js'
import { ServerSystemStatusAPI } from './systemStatus/api.js'
import { ServerUserAPI } from './api/user.js'
import { ServerUserActionAPI } from './api/userActions.js'
import { SystemAPIClass } from './api/system.js'
import { MongoAPIClass } from './api/mongo.js'

import { playoutDebugMethods } from './api/playout/debug.js'
import { ingestDebugMethods } from './api/ingest/debug.js'

import type { AnyMethodApiRegistration, MethodApiRegistration, MethodRegistry } from './methodRegistry.js'

/**
 * The complete set of API method registrations.
 *
 * The `satisfies` clause is the safety net: it is keyed off `IMeteorCall` — the exact interface the
 * client method wrappers are built from, ensuring everything is defined correctly.
 */
export const METHOD_REGISTRATIONS = {
	blueprint: { methods: BlueprintAPIMethods, class: ServerBlueprintAPI },
	client: { methods: ClientAPIMethods, class: ServerClientAPIClass },
	externalMessages: { methods: ExternalMessageQueueAPIMethods, class: ServerExternalMessageQueueAPI },
	migration: { methods: MigrationAPIMethods, class: ServerMigrationAPI },
	peripheralDevice: { methods: PeripheralDeviceAPIMethods, class: ServerPeripheralDeviceAPIClass },
	playout: { methods: PlayoutAPIMethods, class: ServerPlayoutAPIClass },
	rundown: { methods: RundownAPIMethods, class: ServerRundownAPIClass },
	rundownLayout: { methods: RundownLayoutsAPIMethods, class: ServerRundownLayoutsAPI },
	snapshot: { methods: SnapshotAPIMethods, class: ServerSnapshotAPI },
	showstyles: { methods: ShowStylesAPIMethods, class: ServerShowStylesAPI },
	triggeredActions: { methods: TriggeredActionsAPIMethods, class: ServerTriggeredActionsAPI },
	studio: { methods: StudiosAPIMethods, class: ServerStudiosAPI },
	systemStatus: { methods: SystemStatusAPIMethods, class: ServerSystemStatusAPI },
	user: { methods: UserAPIMethods, class: ServerUserAPI },
	userAction: { methods: UserActionAPIMethods, class: ServerUserActionAPI },
	system: { methods: SystemAPIMethods, class: SystemAPIClass },
	mongo: { methods: MongoAPIMethods, class: MongoAPIClass, secret: true },
} satisfies { [K in keyof IMeteorCall]: MethodApiRegistration<IMeteorCall[K]> }

/** Register every API method on the given registry. */
export function registerAllApiMethods(registry: MethodRegistry): void {
	for (const registration of Object.values<AnyMethodApiRegistration>(METHOD_REGISTRATIONS)) {
		registry.registerApi(registration)
	}

	// Developer-only debug methods. These are not part of `IMeteorCall`, but they must still live on
	// the registry to be usable
	registry.registerDebugMethods(playoutDebugMethods)
	registry.registerDebugMethods(ingestDebugMethods)
}
