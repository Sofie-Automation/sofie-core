import { describe, it, expect, vi } from 'vitest'
import { readAllMessages, writeMessage } from '../../../api/serviceMessages/serviceMessagesApi.js'
import * as CoreSystemUtil from '../../../coreSystem/collection.js'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import {
	Criticality,
	type ExternalServiceMessage,
	type ICoreSystem,
	type ServiceMessage,
} from '@sofie-automation/meteor-lib/dist/collections/CoreSystem'
import { CoreSystem } from '../../../collections/index.js'
import { SupressLogMessages } from '../../../__mocks__/suppressLogging.js'
import { wrapDefaultObject } from '@sofie-automation/corelib/dist/settings/objectWithOverrides'

function convertExternalToServiceMessage(message: ExternalServiceMessage): ServiceMessage {
	return {
		...message,
		timestamp: new Date(message.timestamp).getTime(),
	}
}

vi.mock('../../../collections/index.js')

const message1: ExternalServiceMessage = {
	id: '294a7079efdce49fb553e52d9e352e24',
	criticality: Criticality.CRITICAL,
	message: 'Something is wrong that should have been right',
	sender: 'ola',
	timestamp: new Date(),
}

const message2: ExternalServiceMessage = {
	id: '4d6fb1e005ac3364784acc7194e329c2',
	criticality: Criticality.WARNING,
	message: 'Something is rotten in the state of Denmark',
	sender: 'ola',
	timestamp: new Date(),
}

const fakeCoreSystem: ICoreSystem = {
	_id: protectString('core'),
	created: 1,
	modified: 2,
	version: '3',
	previousVersion: null,
	serviceMessages: {},
	settingsWithOverrides: wrapDefaultObject({} as any),
	lastBlueprintConfig: undefined,
}

describe('Service messages internal API', () => {
	// const mockedGetCoreSystem: Mock<typeof CoreSystem.getCoreSystem> = CoreSystem.getCoreSystem as any

	describe('readAllMessages', () => {
		it('should throw when core system object cant be accessed', async () => {
			const spy = vi.spyOn(CoreSystemUtil, 'getCoreSystemAsync').mockImplementation(async () => undefined)
			SupressLogMessages.suppressLogMessage(/coreSystem\.serviceMessages doesnt exist/i)

			await expect(readAllMessages()).rejects.toThrow()

			spy.mockRestore()
		})

		it('should throw when core system object doesnt have a serviceMessages field', async () => {
			const spy = vi.spyOn(CoreSystemUtil, 'getCoreSystemAsync').mockImplementation(async () => {
				const brokenCore = { ...fakeCoreSystem }
				// @ts-expect-error
				delete brokenCore.serviceMessages
				return brokenCore
			})

			SupressLogMessages.suppressLogMessage(/coreSystem\.serviceMessages doesnt exist/i)
			await expect(readAllMessages()).rejects.toThrow()

			spy.mockRestore()
		})

		it('should return an empty array when there are no service messages', async () => {
			const cs = { ...fakeCoreSystem }
			cs.serviceMessages = {}
			const spy = vi.spyOn(CoreSystemUtil, 'getCoreSystemAsync').mockImplementation(async () => cs)

			const actual = await readAllMessages()

			expect(actual).toEqual([])

			spy.mockRestore()
		})

		it('should return all service messages as an array', async () => {
			const cs = { ...fakeCoreSystem }
			cs.serviceMessages[message1.id] = convertExternalToServiceMessage(message1)
			cs.serviceMessages[message2.id] = convertExternalToServiceMessage(message2)
			const spy = vi.spyOn(CoreSystemUtil, 'getCoreSystemAsync').mockImplementation(async () => cs)

			const actual = await readAllMessages()

			expect(actual).toContainEqual(convertExternalToServiceMessage(message1))
			expect(actual).toContainEqual(convertExternalToServiceMessage(message2))
			spy.mockRestore()
		})
	})

	describe('writeMessage', () => {
		it('should throw when core system object cant be accessed', async () => {
			const spy = vi.spyOn(CoreSystemUtil, 'getCoreSystemAsync').mockImplementation(async () => undefined)

			await expect(writeMessage({} as any)).rejects.toThrow()

			spy.mockRestore()
		})

		it('should throw when core system object doesnt have a serviceMessages field', async () => {
			const spy = vi.spyOn(CoreSystemUtil, 'getCoreSystemAsync').mockImplementation(async () => {
				const brokenCore = { ...fakeCoreSystem }
				// @ts-expect-error
				delete brokenCore.serviceMessages
				return brokenCore
			})

			await expect(writeMessage({} as any)).rejects.toThrow()

			spy.mockRestore()
		})

		it('should set isUpdate flag true when message with given id exists in system already', async () => {
			const cs = Object.assign({}, fakeCoreSystem, {
				serviceMessages: {},
			})
			cs.serviceMessages[message1.id] = convertExternalToServiceMessage(message1)
			const spy = vi.spyOn(CoreSystemUtil, 'getCoreSystemAsync').mockImplementation(async () => cs)

			const actual = await writeMessage(convertExternalToServiceMessage(message1))

			expect(actual).toHaveProperty('isUpdate', true)
			spy.mockRestore()
		})

		it('should set isUpdate flag false when message does not already exist in system', async () => {
			const cs = Object.assign({}, fakeCoreSystem, {
				serviceMessages: {},
			})
			cs.serviceMessages[message1.id] = convertExternalToServiceMessage(message1)
			const spy = vi.spyOn(CoreSystemUtil, 'getCoreSystemAsync').mockImplementation(async () => cs)
			const actual = await writeMessage(convertExternalToServiceMessage(message2))

			expect(actual).toHaveProperty('isUpdate', false)
			spy.mockRestore()
		})

		it('should write message to CoreSystem.serviceMessages', async () => {
			const expected: Record<string, ServiceMessage> = {}
			expected[message2.id] = convertExternalToServiceMessage(message2)
			const cs = Object.assign({}, fakeCoreSystem, {
				serviceMessages: {},
			})
			const spyGetCoreSystem = vi.spyOn(CoreSystemUtil, 'getCoreSystemAsync').mockImplementation(async () => cs)

			await writeMessage(convertExternalToServiceMessage(message2))

			expect(CoreSystem.updateAsync).toHaveBeenCalledWith(cs._id, {
				$set: {
					serviceMessages: expected,
				},
			})
			spyGetCoreSystem.mockRestore()
		})

		it('should leave existing messages untouched', async () => {
			const expected: Record<string, ServiceMessage> = {}
			expected[message1.id] = convertExternalToServiceMessage(message1)
			expected[message2.id] = convertExternalToServiceMessage(message2)
			const cs = Object.assign({}, fakeCoreSystem, {
				serviceMessages: {},
			})
			cs.serviceMessages[message1.id] = convertExternalToServiceMessage(message1)
			const spy = vi.spyOn(CoreSystemUtil, 'getCoreSystemAsync').mockImplementation(async () => cs)
			await writeMessage(convertExternalToServiceMessage(message2))

			expect(CoreSystem.updateAsync).toHaveBeenCalledWith(cs._id, {
				$set: {
					serviceMessages: expected,
				},
			})
			spy.mockRestore()
		})

		it('should throw when message cant be written', async () => {
			SupressLogMessages.suppressLogMessage(/lol/i)
			const spyUpdate = vi.spyOn(CoreSystem, 'updateAsync').mockImplementation(() => {
				throw new Error('lol')
			})
			const cs = Object.assign({}, fakeCoreSystem, {
				serviceMessages: {},
			})
			const spyGetCoreSystem = vi.spyOn(CoreSystemUtil, 'getCoreSystemAsync').mockImplementation(async () => cs)

			await expect(writeMessage(convertExternalToServiceMessage(message2))).rejects.toThrow()

			spyGetCoreSystem.mockRestore()
			spyUpdate.mockRestore()
		})
	})
})
