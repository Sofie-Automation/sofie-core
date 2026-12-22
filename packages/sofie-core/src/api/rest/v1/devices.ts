import { z } from 'zod'
import { protectString, unprotectString } from '@sofie-automation/corelib/dist/protectedString'
import {
	type APIPeripheralDevice,
	type DevicesRestAPI,
	type PeripheralDeviceActionRestart,
	PeripheralDeviceActionType,
} from '../../../lib/rest/v1/index.js'
import { logger } from '../../../logging.js'
import type { APIFactory, APIRegisterHook, ServerAPIContext } from './types.js'
import type { PeripheralDeviceId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { check } from '../../../lib/check.js'
import { ClientAPI } from '@sofie-automation/meteor-lib/dist/api/client'
import { PeripheralDevices } from '../../../collections/index.js'
import type { PeripheralDevice } from '@sofie-automation/corelib/dist/dataModel/PeripheralDevice'
import { UserError, UserErrorMessage } from '@sofie-automation/corelib/dist/error'
import { APIPeripheralDeviceFrom } from './typeConversion.js'
import { executePeripheralDeviceFunction } from '../../peripheralDevice/executeFunction.js'
import { assertNever } from '@sofie-automation/corelib/dist/lib'
import type { DDPClientConnection } from '../../../ddp-server/types.js'

class DevicesServerAPI implements DevicesRestAPI {
	async getPeripheralDevices(
		_connection: DDPClientConnection,
		_event: string
	): Promise<ClientAPI.ClientResponse<Array<{ id: string }>>> {
		const peripheralDevices = (await PeripheralDevices.findFetchAsync({}, { projection: { _id: 1 } })) as Array<
			Pick<PeripheralDevice, '_id'>
		>
		return ClientAPI.responseSuccess(peripheralDevices.map((p) => ({ id: unprotectString(p._id) })))
	}

	async getPeripheralDevice(
		_connection: DDPClientConnection,
		_event: string,
		deviceId: PeripheralDeviceId
	): Promise<ClientAPI.ClientResponse<APIPeripheralDevice>> {
		const device = await PeripheralDevices.findOneAsync(deviceId)
		if (!device)
			return ClientAPI.responseError(
				UserError.from(
					new Error(`Device ${deviceId} does not exist`),
					UserErrorMessage.PeripheralDeviceNotFound,
					undefined,
					404
				)
			)
		return ClientAPI.responseSuccess(APIPeripheralDeviceFrom(device))
	}

	async peripheralDeviceAction(
		_connection: DDPClientConnection,
		_event: string,
		deviceId: PeripheralDeviceId,
		action: PeripheralDeviceActionRestart
	): Promise<ClientAPI.ClientResponse<void>> {
		const device = await PeripheralDevices.findOneAsync(deviceId)
		if (!device)
			return ClientAPI.responseError(
				UserError.from(
					new Error(`Device ${deviceId} does not exist`),
					UserErrorMessage.PeripheralDeviceNotFound,
					undefined,
					404
				)
			)

		switch (action.type) {
			case PeripheralDeviceActionType.RESTART:
				// This dispatches the command but does not wait for it to complete
				await executePeripheralDeviceFunction(deviceId, 'killProcess', 1).catch(logger.error)
				break
			default:
				assertNever(action.type)
		}

		return ClientAPI.responseSuccess(undefined, 202)
	}
}

class DevicesAPIFactory implements APIFactory<DevicesRestAPI> {
	createServerAPI(_context: ServerAPIContext): DevicesRestAPI {
		return new DevicesServerAPI()
	}
}

export function registerRoutes(registerRoute: APIRegisterHook<DevicesRestAPI>): void {
	const devicesAPIFactory = new DevicesAPIFactory()

	registerRoute<never, never, Array<{ id: string }>>(
		'get',
		'/devices',
		new Map(),
		devicesAPIFactory,
		async (serverAPI, connection, event, _params, _body) => {
			logger.info(`API GET: peripheral devices`)
			return await serverAPI.getPeripheralDevices(connection, event)
		}
	)

	registerRoute<{ deviceId: string }, never, APIPeripheralDevice>(
		'get',
		'/devices/:deviceId',
		new Map(),
		devicesAPIFactory,
		async (serverAPI, connection, event, params, _) => {
			const deviceId = protectString<PeripheralDeviceId>(params.deviceId)
			logger.info(`API GET: peripheral device ${deviceId}`)

			check(deviceId, z.string())
			return await serverAPI.getPeripheralDevice(connection, event, deviceId)
		}
	)

	registerRoute<{ deviceId: string }, { action: string }, void>(
		'post',
		'/devices/:deviceId/action',
		new Map(),
		devicesAPIFactory,
		async (serverAPI, connection, event, params, body) => {
			const deviceId = protectString<PeripheralDeviceId>(params.deviceId)
			logger.info(`API POST: peripheral device ${deviceId} action ${body.action}`)

			check(deviceId, z.string())
			check(body.action, z.string())
			const peripheralAction = { type: body.action as PeripheralDeviceActionType }
			return await serverAPI.peripheralDeviceAction(connection, event, deviceId, peripheralAction)
		}
	)
}
