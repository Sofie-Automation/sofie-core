import { MethodContextAPI } from './methodContext.js'
import type { NewUserAPI } from '@sofie-automation/meteor-lib/dist/api/user'
import { triggerWriteAccessBecauseNoCheckNecessary } from '../security/securityVerify.js'
import { parseUserPermissions, type UserPermissions } from '@sofie-automation/meteor-lib/dist/userPermissions'
import { USER_PERMISSIONS_HEADER } from '../security/auth.js'

export class ServerUserAPI extends MethodContextAPI implements NewUserAPI {
	async getUserPermissions(): Promise<UserPermissions> {
		triggerWriteAccessBecauseNoCheckNecessary()
		return parseUserPermissions(this.connection?.httpHeaders?.[USER_PERMISSIONS_HEADER])
	}
}
