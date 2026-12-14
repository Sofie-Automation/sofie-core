import { describe, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest'
import _ from 'underscore'
import path from 'path'
import os from 'os'
import { promises as fsp } from 'fs'
import { setupDefaultStudioEnvironment, packageBlueprint } from '../../../__mocks__/helpers/database'
import { literal, getRandomId, getRandomString } from '@sofie-automation/corelib/dist/lib'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { Blueprint } from '@sofie-automation/corelib/dist/dataModel/Blueprint'
import { BlueprintId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { BlueprintManifestType } from '@sofie-automation/blueprints-integration'
import { SYSTEM_ID, ICoreSystem } from '@sofie-automation/meteor-lib/dist/collections/CoreSystem'
import { insertBlueprint, uploadBlueprint, uploadBlueprintAsset, ServerBlueprintAPI } from '../api'
import { BlueprintAPIMethods } from '@sofie-automation/meteor-lib/dist/api/blueprint'
import { Blueprints, CoreSystem } from '../../../collections'
import { SupressLogMessages } from '../../../__mocks__/suppressLogging'
import { JSONBlobStringify } from '@sofie-automation/shared-lib/dist/lib/JSONBlob'
import * as CoreSystemAPI from '../../../coreSystem'
import { makeMeteorCallForTest } from '../../../__mocks__/helpers/methods'
import { DDPClientConnection } from '../../../ddp-server/types'
import { test } from '../../../__mocks__/helpers/testLifetime'

// we don't want the deviceTriggers observer to start up at this time
vi.mock('../../deviceTriggers/observer')

const MeteorCall = makeMeteorCallForTest({ methods: BlueprintAPIMethods, class: ServerBlueprintAPI })

/** @param signal The lifetime of the connection: the test's */
function mockConnection(signal: AbortSignal): DDPClientConnection {
	return {
		id: 'mockConnectionId',
		signal,
		close: () => undefined,
		onClose: () => undefined,
		clientAddress: '127.0.0.1',
		httpHeaders: {},
	}
}

describe('Test blueprint management api', () => {
	beforeAll(async () => {
		await setupDefaultStudioEnvironment()
	})

	async function getCurrentBlueprintIds() {
		return _.pluck(await Blueprints.findFetchAsync({}), '_id')
	}
	async function ensureSystemBlueprint() {
		const existingBp = await Blueprints.findOneAsync({ blueprintType: BlueprintManifestType.SYSTEM })
		if (existingBp) {
			return existingBp
		} else {
			const blueprint: Blueprint = {
				_id: getRandomId(),
				name: 'Fake blueprint',
				hasCode: true,
				code: `({default: (() => 5)()})`,
				created: 0,
				modified: 0,

				blueprintId: '',
				blueprintType: BlueprintManifestType.SYSTEM,
				blueprintHash: getRandomString(),

				studioConfigSchema: JSONBlobStringify({}),
				showStyleConfigSchema: JSONBlobStringify({}),

				databaseVersion: {
					system: undefined,
				},

				blueprintVersion: '',
				integrationVersion: '',
				TSRVersion: '',
				hasFixUpFunction: false,
			}
			await Blueprints.insertAsync(blueprint)
			return blueprint
		}
	}

	describe('assignSystemBlueprint', () => {
		async function getActiveSystemBlueprintId() {
			const core = (await CoreSystem.findOneAsync(SYSTEM_ID)) as ICoreSystem
			expect(core).toBeTruthy()
			return core.blueprintId
		}

		test('empty id', async () => {
			const initialBlueprintId = await getActiveSystemBlueprintId()

			SupressLogMessages.suppressLogMessage(/Blueprint not found/i)
			await expect(
				MeteorCall.blueprint.assignSystemBlueprint(protectString<BlueprintId>(''))
			).rejects.toThrowSofieError(404, 'Blueprint not found')

			expect(await getActiveSystemBlueprintId()).toEqual(initialBlueprintId)
		})
		test('unknown id', async () => {
			const blueprint = await ensureSystemBlueprint()
			const initialBlueprintId = await getActiveSystemBlueprintId()

			SupressLogMessages.suppressLogMessage(/Blueprint not found/i)
			await expect(
				MeteorCall.blueprint.assignSystemBlueprint(protectString<BlueprintId>(blueprint._id + '_no'))
			).rejects.toThrowSofieError(404, 'Blueprint not found')

			expect(await getActiveSystemBlueprintId()).toEqual(initialBlueprintId)
		})
		test('good', async () => {
			const blueprint = await ensureSystemBlueprint()

			// Ensure starts off 'wrong'
			expect(await getActiveSystemBlueprintId()).not.toEqual(blueprint._id)

			await MeteorCall.blueprint.assignSystemBlueprint(blueprint._id)

			// Ensure ends up good
			expect(await getActiveSystemBlueprintId()).toEqual(blueprint._id)
		})
		test('unassign', async () => {
			// Ensure starts off 'wrong'
			expect(await getActiveSystemBlueprintId()).toBeTruthy()

			await MeteorCall.blueprint.assignSystemBlueprint()

			// Ensure ends up good
			expect(await getActiveSystemBlueprintId()).toBeFalsy()
		})
		test('wrong type', async () => {
			const blueprint = (await Blueprints.findOneAsync({
				blueprintType: BlueprintManifestType.SHOWSTYLE,
			})) as Blueprint
			expect(blueprint).toBeTruthy()

			// Ensure starts off 'wrong'
			const initialBlueprintId = await getActiveSystemBlueprintId()
			expect(initialBlueprintId).not.toEqual(blueprint._id)

			SupressLogMessages.suppressLogMessage(/Blueprint not of type SYSTEM/i)
			await expect(MeteorCall.blueprint.assignSystemBlueprint(blueprint._id)).rejects.toThrowSofieError(
				404,
				'Blueprint not of type SYSTEM'
			)

			// Ensure ends up good
			expect(await getActiveSystemBlueprintId()).toEqual(initialBlueprintId)
		})
	})

	describe('removeBlueprint', () => {
		test('undefined id', async () => {
			SupressLogMessages.suppressLogMessage(/Match error/i)
			await expect(MeteorCall.blueprint.removeBlueprint(undefined as any)).rejects.toThrowSofieError(
				400,
				'Match error: Invalid input: expected string, received undefined'
			)
		})

		test('empty id', async () => {
			SupressLogMessages.suppressLogMessage(/Blueprint id/i)
			await expect(MeteorCall.blueprint.removeBlueprint(protectString(''))).rejects.toThrowSofieError(
				404,
				'Blueprint id "" was not found'
			)
		})
		// eslint-disable-next-line vitest/expect-expect
		test('missing id', async () => {
			// Should not error
			await MeteorCall.blueprint.removeBlueprint(protectString('not_a_real_blueprint'))
		})
		test('good', async () => {
			const blueprint = await ensureSystemBlueprint()
			expect(await Blueprints.findOneAsync(blueprint._id)).toBeTruthy()

			await MeteorCall.blueprint.removeBlueprint(blueprint._id)

			expect(await Blueprints.findOneAsync(blueprint._id)).toBeFalsy()
		})
	})

	describe('insertBlueprint', () => {
		test('no params', async () => {
			const initialBlueprints = await getCurrentBlueprintIds()

			const newId = await MeteorCall.blueprint.insertBlueprint()
			expect(newId).toBeTruthy()

			const finalBlueprints = await getCurrentBlueprintIds()
			expect(finalBlueprints).toContain(newId)

			expect(finalBlueprints).toEqual(initialBlueprints.concat(newId))

			// Check some props
			const blueprint = (await Blueprints.findOneAsync(newId)) as Blueprint
			expect(blueprint).toBeTruthy()
			expect(blueprint.name).toBeTruthy()
			expect(blueprint.blueprintType).toBeFalsy()
		})
		test('with name', async ({ lifetime }) => {
			const rawName = 'some_fake_name'
			const newId = await insertBlueprint(mockConnection(lifetime), undefined, rawName)
			expect(newId).toBeTruthy()

			// Check some props
			const blueprint = (await Blueprints.findOneAsync(newId)) as Blueprint
			expect(blueprint).toBeTruthy()
			expect(blueprint.name).toEqual(rawName)
			expect(blueprint.blueprintType).toBeFalsy()
		})
		test('with type', async ({ lifetime }) => {
			const type = BlueprintManifestType.STUDIO
			const newId = await insertBlueprint(mockConnection(lifetime), type)
			expect(newId).toBeTruthy()

			// Check some props
			const blueprint = (await Blueprints.findOneAsync(newId)) as Blueprint
			expect(blueprint).toBeTruthy()
			expect(blueprint.name).toBeTruthy()
			expect(blueprint.blueprintType).toEqual(type)
		})
	})

	describe('uploadBlueprint', () => {
		test('empty id', async ({ lifetime }) => {
			await expect(uploadBlueprint(mockConnection(lifetime), protectString(''), '0')).rejects.toThrowSofieError(
				400,
				'Blueprint id "" is not valid'
			)
		})
		test('empty body', async ({ lifetime }) => {
			await expect(
				uploadBlueprint(mockConnection(lifetime), protectString('blueprint99'), '')
			).rejects.toMatchToString(/Error evaluating Blueprint "blueprint99"(.+)/)
		})
		test('body not a manifest', async ({ lifetime }) => {
			await expect(
				uploadBlueprint(mockConnection(lifetime), protectString('blueprint99'), `({default: (() => 5)()})`)
			).rejects.toThrowSofieError(400, 'Blueprint blueprint99 returned a manifest of type number')
		})
		test('manifest missing blueprintType', async ({ lifetime }) => {
			const blueprintStr = packageBlueprint({}, () => {
				return {
					blueprintType: undefined as any,
					blueprintVersion: '0.0.0',
					integrationVersion: '0.0.0',
					TSRVersion: '0.0.0',

					// studioConfigManifest: [],
					// getBaseline: (context: IStudioContext): TSRTimelineObjBase[] => {
					// 	return []
					// },
					// getShowStyleId: (context: IStudioConfigContext, showStyles: Array<IBlueprintShowStyleBase>, ingestRundown: IngestRundown): string | null => {
					// 	return showStyles[0]._id
					// }
				}
			})
			await expect(
				uploadBlueprint(mockConnection(lifetime), protectString('blueprint99'), blueprintStr)
			).rejects.toThrowSofieError(
				400,
				`Blueprint blueprint99 returned a manifest of unknown blueprintType "undefined"`
			)
		})
		test('replace existing with different type', async ({ lifetime }) => {
			const BLUEPRINT_TYPE = BlueprintManifestType.STUDIO
			const blueprintStr = packageBlueprint(
				{
					BLUEPRINT_TYPE,
				},
				() => {
					return {
						blueprintType: BLUEPRINT_TYPE,
						blueprintVersion: '0.0.0',
						integrationVersion: '0.0.0',
						TSRVersion: '0.0.0',
					}
				}
			)

			const existingBlueprint = (await Blueprints.findOneAsync({
				blueprintType: BlueprintManifestType.SHOWSTYLE,
			})) as Blueprint
			expect(existingBlueprint).toBeTruthy()

			await expect(
				uploadBlueprint(mockConnection(lifetime), existingBlueprint._id, blueprintStr)
			).rejects.toThrowSofieError(
				400,
				`Cannot replace old blueprint (of type "showstyle") with new blueprint of type "studio"`
			)
		})
		test('success - showstyle', async ({ lifetime }) => {
			const BLUEPRINT_TYPE = BlueprintManifestType.SHOWSTYLE
			const blueprintStr = packageBlueprint(
				{
					BLUEPRINT_TYPE,
				},
				() => {
					return {
						blueprintId: 'ss1',
						blueprintType: BLUEPRINT_TYPE,
						blueprintVersion: '0.1.0',
						integrationVersion: '0.2.0',
						TSRVersion: '0.3.0',
						showStyleConfigSchema: JSON.stringify({ show1: true }) as any,
						studioConfigSchema: JSON.stringify({ studio1: true }) as any,
					}
				}
			)

			const blueprint = await uploadBlueprint(
				mockConnection(lifetime),
				protectString('tmp_showstyle'),
				blueprintStr
			)
			expect(blueprint).toBeTruthy()
			expect(blueprint).toMatchObject(
				literal<Omit<Blueprint, 'created' | 'modified' | 'databaseVersion' | 'blueprintHash'>>({
					_id: protectString('tmp_showstyle'),
					name: 'tmp_showstyle',
					blueprintType: BLUEPRINT_TYPE,
					blueprintId: 'ss1',
					blueprintVersion: '0.1.0',
					integrationVersion: '0.2.0',
					TSRVersion: '0.3.0',
					showStyleConfigSchema: JSON.stringify({ show1: true }) as any,
					hasCode: !!blueprintStr,
					code: blueprintStr,
					hasFixUpFunction: false,
				})
			)
			expect(blueprint.studioConfigSchema).toBeUndefined()
		})
		test('success - studio', async ({ lifetime }) => {
			const BLUEPRINT_TYPE = BlueprintManifestType.STUDIO
			const blueprintStr = packageBlueprint(
				{
					BLUEPRINT_TYPE,
				},
				() => {
					return {
						blueprintType: BLUEPRINT_TYPE,
						blueprintVersion: '0.1.0',
						integrationVersion: '0.2.0',
						TSRVersion: '0.3.0',
						showStyleConfigSchema: JSON.stringify({ show1: true }) as any,
						studioConfigSchema: JSON.stringify({ studio1: true }) as any,
					}
				}
			)

			const blueprint = await uploadBlueprint(
				mockConnection(lifetime),
				protectString('tmp_studio'),
				blueprintStr,
				{
					blueprintName: 'tmp name',
				}
			)
			expect(blueprint).toBeTruthy()
			expect(blueprint).toMatchObject(
				literal<Omit<Blueprint, 'created' | 'modified' | 'databaseVersion' | 'blueprintHash'>>({
					_id: protectString('tmp_studio'),
					name: 'tmp name',
					blueprintId: '',
					blueprintType: BLUEPRINT_TYPE,
					blueprintVersion: '0.1.0',
					integrationVersion: '0.2.0',
					TSRVersion: '0.3.0',
					studioConfigSchema: JSONBlobStringify({ studio1: true } as any),
					hasCode: !!blueprintStr,
					code: blueprintStr,
					hasFixUpFunction: false,
				})
			)
			expect(blueprint.showStyleConfigSchema).toBeUndefined()
		})
		test('success - system', async ({ lifetime }) => {
			const BLUEPRINT_TYPE = BlueprintManifestType.SYSTEM
			const blueprintStr = packageBlueprint(
				{
					BLUEPRINT_TYPE,
				},
				() => {
					return {
						blueprintId: 'sys',
						blueprintType: BLUEPRINT_TYPE,
						blueprintVersion: '0.1.0',
						integrationVersion: '0.2.0',
						TSRVersion: '0.3.0',
						showStyleConfigSchema: JSON.stringify({ show1: true }) as any,
						studioConfigSchema: JSON.stringify({ studio1: true }) as any,
					}
				}
			)

			const blueprint = await uploadBlueprint(
				mockConnection(lifetime),
				protectString('tmp_system'),
				blueprintStr,
				{
					blueprintName: 'tmp name',
				}
			)
			expect(blueprint).toBeTruthy()
			expect(blueprint).toMatchObject(
				literal<Omit<Blueprint, 'created' | 'modified' | 'databaseVersion' | 'blueprintHash'>>({
					_id: protectString('tmp_system'),
					name: 'tmp name',
					blueprintId: 'sys',
					blueprintType: BLUEPRINT_TYPE,
					blueprintVersion: '0.1.0',
					integrationVersion: '0.2.0',
					TSRVersion: '0.3.0',
					hasCode: !!blueprintStr,
					code: blueprintStr,
					hasFixUpFunction: false,
				})
			)
			expect(blueprint.showStyleConfigSchema).toBeUndefined()
			expect(blueprint.studioConfigSchema).toBeUndefined()
		})
		test('update - studio', async ({ lifetime }) => {
			const BLUEPRINT_TYPE = BlueprintManifestType.STUDIO
			const blueprintStr = packageBlueprint(
				{
					BLUEPRINT_TYPE,
				},
				() => {
					return {
						blueprintType: BLUEPRINT_TYPE,
						blueprintVersion: '0.1.0',
						integrationVersion: '0.2.0',
						TSRVersion: '0.3.0',
						showStyleConfigSchema: JSON.stringify({ show1: true }) as any,
						studioConfigSchema: JSON.stringify({ studio1: true }) as any,
					}
				}
			)

			const existingBlueprint = (await Blueprints.findOneAsync({
				blueprintType: BlueprintManifestType.STUDIO,
			})) as Blueprint
			expect(existingBlueprint).toBeTruthy()
			expect(existingBlueprint.blueprintId).toBeFalsy()

			const blueprint = await uploadBlueprint(mockConnection(lifetime), existingBlueprint._id, blueprintStr)
			expect(blueprint).toBeTruthy()
			expect(blueprint).toMatchObject(
				literal<Omit<Blueprint, 'created' | 'modified' | 'databaseVersion' | 'blueprintHash'>>({
					_id: existingBlueprint._id,
					name: existingBlueprint.name,
					blueprintId: '',
					blueprintType: BLUEPRINT_TYPE,
					blueprintVersion: '0.1.0',
					integrationVersion: '0.2.0',
					TSRVersion: '0.3.0',
					studioConfigSchema: JSONBlobStringify({ studio1: true } as any),
					hasCode: !!blueprintStr,
					code: blueprintStr,
					hasFixUpFunction: false,
				})
			)
			expect(blueprint.showStyleConfigSchema).toBeUndefined()
		})
		test('update - matching blueprintId', async ({ lifetime }) => {
			const BLUEPRINT_TYPE = BlueprintManifestType.SHOWSTYLE
			const blueprintStr = packageBlueprint(
				{
					BLUEPRINT_TYPE,
				},
				() => {
					return {
						blueprintId: 'ss1',
						blueprintType: BLUEPRINT_TYPE,
						blueprintVersion: '0.1.0',
						integrationVersion: '0.2.0',
						TSRVersion: '0.3.0',
						showStyleConfigSchema: JSON.stringify({ show1: true }) as any,
						studioConfigSchema: JSON.stringify({ studio1: true }) as any,
					}
				}
			)

			const existingBlueprint = (await Blueprints.findOneAsync({
				blueprintType: BlueprintManifestType.SHOWSTYLE,
				blueprintId: 'ss1',
			})) as Blueprint
			expect(existingBlueprint).toBeTruthy()
			expect(existingBlueprint.blueprintId).toBeTruthy()

			const blueprint = await uploadBlueprint(mockConnection(lifetime), existingBlueprint._id, blueprintStr)
			expect(blueprint).toBeTruthy()
			expect(blueprint).toMatchObject(
				literal<Omit<Blueprint, 'created' | 'modified' | 'databaseVersion' | 'blueprintHash'>>({
					_id: existingBlueprint._id,
					name: existingBlueprint.name,
					blueprintId: 'ss1',
					blueprintType: BLUEPRINT_TYPE,
					blueprintVersion: '0.1.0',
					integrationVersion: '0.2.0',
					TSRVersion: '0.3.0',
					showStyleConfigSchema: JSONBlobStringify({ show1: true } as any),
					hasCode: !!blueprintStr,
					code: blueprintStr,
					hasFixUpFunction: false,
				})
			)
			expect(blueprint.studioConfigSchema).toBeUndefined()
		})
		test('update - change blueprintId', async ({ lifetime }) => {
			const BLUEPRINT_TYPE = BlueprintManifestType.SHOWSTYLE
			const blueprintStr = packageBlueprint(
				{
					BLUEPRINT_TYPE,
				},
				() => {
					return {
						blueprintId: 'show2',
						blueprintType: BLUEPRINT_TYPE,
						blueprintVersion: '0.1.0',
						integrationVersion: '0.2.0',
						TSRVersion: '0.3.0',
						showStyleConfigSchema: JSON.stringify({ show1: true }) as any,
						studioConfigSchema: JSON.stringify({ studio1: true }) as any,
					}
				}
			)

			const existingBlueprint = (await Blueprints.findOneAsync({
				blueprintType: BlueprintManifestType.SHOWSTYLE,
				blueprintId: 'ss1',
			})) as Blueprint
			expect(existingBlueprint).toBeTruthy()
			expect(existingBlueprint.blueprintId).toBeTruthy()

			await expect(
				uploadBlueprint(mockConnection(lifetime), existingBlueprint._id, blueprintStr)
			).rejects.toThrowSofieError(
				422,
				`Cannot replace old blueprint "${existingBlueprint._id}" ("ss1") with new blueprint "show2"`
			)
		})
		test('content hash is stable for identical code and changes when code changes', async ({ lifetime }) => {
			const BLUEPRINT_TYPE = BlueprintManifestType.SHOWSTYLE
			const blueprintStr = packageBlueprint(
				{
					BLUEPRINT_TYPE,
				},
				() => {
					return {
						blueprintId: 'hash_stable',
						blueprintType: BLUEPRINT_TYPE,
						blueprintVersion: '0.0.1',
						integrationVersion: '0.2.0',
						TSRVersion: '0.3.0',
						showStyleConfigSchema: JSON.stringify({}) as any,
					}
				}
			)
			const blueprintStrChanged = packageBlueprint(
				{
					BLUEPRINT_TYPE,
				},
				() => {
					return {
						blueprintId: 'hash_stable',
						blueprintType: BLUEPRINT_TYPE,
						blueprintVersion: '0.0.1', // same semver
						integrationVersion: '0.2.0',
						TSRVersion: '0.3.0',
						showStyleConfigSchema: JSON.stringify({ changed: true }) as any,
					}
				}
			)

			const first = await uploadBlueprint(mockConnection(lifetime), protectString('tmp_hash'), blueprintStr)
			const second = await uploadBlueprint(mockConnection(lifetime), protectString('tmp_hash'), blueprintStr)
			expect(second.blueprintHash).toEqual(first.blueprintHash)

			const third = await uploadBlueprint(
				mockConnection(lifetime),
				protectString('tmp_hash'),
				blueprintStrChanged
			)
			expect(third.blueprintHash).not.toEqual(first.blueprintHash)
			expect(third.blueprintVersion).toEqual(first.blueprintVersion)
		})
		test('update - drop blueprintId', async ({ lifetime }) => {
			const BLUEPRINT_TYPE = BlueprintManifestType.SHOWSTYLE
			const blueprintStr = packageBlueprint(
				{
					BLUEPRINT_TYPE,
				},
				() => {
					return {
						blueprintType: BLUEPRINT_TYPE,
						blueprintVersion: '0.1.0',
						integrationVersion: '0.2.0',
						TSRVersion: '0.3.0',
						showStyleConfigSchema: JSON.stringify({ show1: true }) as any,
						studioConfigSchema: JSON.stringify({ studio1: true }) as any,
					}
				}
			)

			const existingBlueprint = (await Blueprints.findOneAsync({
				blueprintType: BlueprintManifestType.SHOWSTYLE,
				blueprintId: 'ss1',
			})) as Blueprint
			expect(existingBlueprint).toBeTruthy()
			expect(existingBlueprint.blueprintId).toBeTruthy()

			await expect(
				uploadBlueprint(mockConnection(lifetime), existingBlueprint._id, blueprintStr)
			).rejects.toThrowSofieError(
				422,
				`Cannot replace old blueprint "${existingBlueprint._id}" ("ss1") with new blueprint ""`
			)
		})
	})
	describe('uploadBlueprintAsset', () => {
		let storePath: string

		beforeEach(async () => {
			storePath = await fsp.mkdtemp(path.join(os.tmpdir(), 'sofie-blueprint-assets-'))
			vi.spyOn(CoreSystemAPI, 'getSystemStorePath').mockReturnValue(storePath)
		})

		afterEach(async () => {
			vi.restoreAllMocks()
			await fsp.rm(storePath, { recursive: true, force: true })
		})

		test('writes decoded base64 payload to file', async ({ lifetime }) => {
			const payload = Buffer.from('some fake binary data \u0000\u0001', 'utf8')
			const fileId = 'myBlueprint/logo.bin'

			await uploadBlueprintAsset(mockConnection(lifetime), fileId, payload.toString('base64'))

			const expectedFilePath = path.join(storePath, 'assets', fileId)
			const writtenBuffer = await fsp.readFile(expectedFilePath)
			expect(writtenBuffer.equals(payload)).toBeTruthy()
		})

		test('rejects path traversal attempts', async ({ lifetime }) => {
			await expect(
				uploadBlueprintAsset(mockConnection(lifetime), '../outside.bin', Buffer.from('x').toString('base64'))
			).rejects.toThrow('Asset name outside of asset storage path')
		})
	})
})
