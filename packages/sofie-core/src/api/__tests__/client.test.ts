import { describe, test, expect, beforeAll } from 'vitest'
import { UserActionsLogItem } from '@sofie-automation/meteor-lib/dist/collections/UserActionsLog'
import { ClientAPIMethods } from '@sofie-automation/meteor-lib/dist/api/client'
import { LogLevel } from '@sofie-automation/meteor-lib/dist/lib'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { PeripheralDeviceCommand } from '@sofie-automation/corelib/dist/dataModel/PeripheralDeviceCommand'
import { logger, setLogLevel } from '../../logging'
import { SofieError } from '@sofie-automation/corelib/dist/error'
import {
	PeripheralDeviceCategory,
	PeripheralDeviceType,
	PERIPHERAL_SUBTYPE_PROCESS,
} from '@sofie-automation/corelib/dist/dataModel/PeripheralDevice'
import { setupMockPeripheralDevice, setupMockStudio } from '../../__mocks__/helpers/database'
import { ServerClientAPIClass } from '../client'
import { PeripheralDeviceId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { PeripheralDeviceCommands, UserActionsLog } from '../../collections'
import { SupressLogMessages } from '../../__mocks__/suppressLogging'
import { makeMeteorCallForTest } from '../../__mocks__/helpers/methods'

const MeteorCall = makeMeteorCallForTest({ methods: ClientAPIMethods, class: ServerClientAPIClass })

setLogLevel(LogLevel.INFO)

const orgSetTimeout = setTimeout

describe('ClientAPI', () => {
	let mockDeviceId: PeripheralDeviceId = protectString<PeripheralDeviceId>('not set yet')
	beforeAll(async () => {
		const studio = await setupMockStudio()
		const mockDevice = await setupMockPeripheralDevice(
			PeripheralDeviceCategory.PLAYOUT,
			PeripheralDeviceType.PLAYOUT,
			PERIPHERAL_SUBTYPE_PROCESS,
			studio
		)
		mockDeviceId = mockDevice._id
	})
	describe('clientErrorReport', () => {
		// eslint-disable-next-line vitest/expect-expect
		test('Returns a success response to the client', async () => {
			SupressLogMessages.suppressLogMessage(/Uncaught error happened in GUI/i)
			// should not throw:
			await MeteorCall.client.clientErrorReport(1000, 'MockString', 'MockLocation')
		})
	})

	describe('callPeripheralDeviceFunction', () => {
		const mockFunctionName = 'mockFunction'
		const mockFailingFunctionName = 'mockFailFunction'
		const mockContext = 'Context description'
		const mockArgs = ['mockArg1', 'mockArg2']

		describe('Call a method on the peripheralDevice', () => {
			let logMethodName = `not set yet`
			let promise: Promise<any>
			beforeAll(async () => {
				logMethodName = `${mockDeviceId}: ${mockFunctionName}`
				promise = MeteorCall.client.callPeripheralDeviceFunction(
					mockContext,
					mockDeviceId,
					undefined,
					mockFunctionName,
					...mockArgs
				)
				promise.catch(() => null) // Dismiss uncaught promise warning
				await new Promise((resolve) => orgSetTimeout(resolve, 100))
			})
			test('Logs the call in UserActionsLog', async () => {
				const log = (await UserActionsLog.findOneAsync({
					method: logMethodName,
				})) as UserActionsLogItem
				expect(log).toBeTruthy()

				expect(log.method).toBe(logMethodName)
				expect(log.userId).toBeDefined()
			})

			test('Sends a call to the peripheralDevice', async () => {
				const pdc = (await PeripheralDeviceCommands.findOneAsync({
					deviceId: mockDeviceId,
					functionName: mockFunctionName,
				})) as PeripheralDeviceCommand
				expect(pdc).toBeTruthy()

				expect(pdc.deviceId).toBe(mockDeviceId)
				expect(pdc.functionName).toBe(mockFunctionName)
				expect(pdc.args).toMatchObject(mockArgs)
			})
			test('Resolves the returned promise once a response from the peripheralDevice is received', async () => {
				await PeripheralDeviceCommands.updateAsync(
					{
						deviceId: mockDeviceId,
						functionName: mockFunctionName,
					},
					{
						$set: {
							hasReply: true,
							reply: 'OK',
						},
					},
					{ multi: true }
				)
				return promise.then(async (value) => {
					const log = (await UserActionsLog.findOneAsync({
						method: logMethodName,
					})) as UserActionsLogItem
					expect(log).toBeTruthy()

					expect(log.success).toBe(true)
					expect(log.doneTime).toBeDefined()
					expect(value).toBe('OK')
				})
			})
		})
		describe('Call a failing method on the peripheralDevice', () => {
			let logMethodName = `not set yet`
			let promise: Promise<unknown>
			beforeAll(async () => {
				logMethodName = `${mockDeviceId}: ${mockFailingFunctionName}`

				promise = MeteorCall.client.callPeripheralDeviceFunction(
					mockContext,
					mockDeviceId,
					undefined,
					mockFailingFunctionName,
					...mockArgs
				)
				promise.catch(() => null) // Dismiss uncaught promise warning

				await new Promise((resolve) => orgSetTimeout(resolve, 100))
			})

			test('Logs the call in UserActionsLog', async () => {
				const log = (await UserActionsLog.findOneAsync({
					method: logMethodName,
				})) as UserActionsLogItem
				expect(log).toBeTruthy()

				expect(log.method).toBe(logMethodName)
				expect(log.userId).toBeDefined()
			})
			test('Sends a call to the peripheralDevice', async () => {
				const pdc = (await PeripheralDeviceCommands.findOneAsync({
					deviceId: mockDeviceId,
					functionName: mockFailingFunctionName,
				})) as PeripheralDeviceCommand
				expect(pdc).toBeTruthy()

				expect(pdc.deviceId).toBe(mockDeviceId)
				expect(pdc.functionName).toBe(mockFailingFunctionName)
				expect(pdc.args).toMatchObject(mockArgs)
			})
			test('Resolves the returned promise once a response from the peripheralDevice is received', async () => {
				SupressLogMessages.suppressLogMessage(/Failed/i)
				SupressLogMessages.suppressLogMessage(/Failed/i)
				await PeripheralDeviceCommands.updateAsync(
					{
						deviceId: mockDeviceId,
						functionName: mockFailingFunctionName,
					},
					{
						$set: {
							hasReply: true,
							replyError: 'Failed',
						},
					},
					{ multi: true }
				)

				// This will probably resolve after around 3s, since that is the timeout time
				// of checkReply and the observeChanges is not implemented in the mock
				await expect(promise).rejects.toThrow(/Failed/)

				const log = (await UserActionsLog.findOneAsync({
					method: logMethodName,
				})) as UserActionsLogItem
				expect(log).toBeTruthy()

				expect(log.success).toBe(false)
				expect(log.doneTime).toBeDefined()
			})
		})
	})

	describe('callBackgroundPeripheralDeviceFunction', () => {
		test('logs a warning instead of an error when timing out via registered method', async () => {
			const warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => logger)
			const errorSpy = jest.spyOn(logger, 'error').mockImplementation(() => logger)

			try {
				let caughtError: unknown
				try {
					await MeteorCall.client.callBackgroundPeripheralDeviceFunction(
						mockDeviceId,
						20,
						'getExpetationManagerStatus'
					)
				} catch (e) {
					caughtError = e
				}

				expect(caughtError).toBeInstanceOf(SofieError)
				expect((caughtError as SofieError).error).toBe(504)
				expect((caughtError as SofieError).logAsWarning).toBe(true)
				expect(warnSpy).toHaveBeenCalled()
				expect(warnSpy.mock.calls[0][0]).toContain(
					'Timeout after 20 ms when executing the function "getExpetationManagerStatus"'
				)
				expect(errorSpy).not.toHaveBeenCalled()
			} finally {
				warnSpy.mockRestore()
				errorSpy.mockRestore()
			}
		})
	})
})
