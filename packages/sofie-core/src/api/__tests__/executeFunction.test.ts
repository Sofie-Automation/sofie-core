import { describe, test, expect } from 'vitest'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { SofieError } from '@sofie-automation/corelib/dist/error'
import { PeripheralDeviceId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { executePeripheralDeviceFunctionWithCustomTimeout } from '../peripheralDevice/executeFunction'

describe('executePeripheralDeviceFunctionWithCustomTimeout', () => {
	test('rejects with SofieError 504 when the peripheral device does not reply before timeout', async () => {
		const deviceId = protectString<PeripheralDeviceId>('device_timeout_test')

		let caughtError: unknown
		try {
			await executePeripheralDeviceFunctionWithCustomTimeout(deviceId, 20, {
				functionName: 'getExpetationManagerStatus',
				args: [],
			})
		} catch (e) {
			caughtError = e
		}

		expect(caughtError).toBeInstanceOf(SofieError)
		expect((caughtError as SofieError).error).toBe(504)
		expect((caughtError as SofieError).logAsWarning).toBe(true)
		expect((caughtError as SofieError).message).toContain(
			'Timeout after 20 ms when executing the function "getExpetationManagerStatus"'
		)
	})
})
