import { describe, test, expect, beforeEach, vi } from 'vitest'
import type {
	RundownPlaylistId,
	AdLibActionId,
	BucketAdLibActionId,
	PartId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import type {
	DBRundownPlaylist,
	SelectedPartInstance,
} from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { UserErrorMessage } from '@sofie-automation/corelib/dist/error'
import { NoteSeverity } from '@sofie-automation/blueprints-integration'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { type MockJobContext, setupDefaultJobEnvironment } from '../../__mocks__/context.js'
import { setupDefaultRundownPlaylist, setupMockShowStyleCompound } from '../../__mocks__/presetCollections.js'
import { handleTakeNextPart } from '../take.js'
import { handleExecuteAdlibAction } from '../adlibAction.js'
import { handleActivateRundownPlaylist } from '../activePlaylistJobs.js'
import type { ActionExecutionContext } from '../../blueprints/context/adlibActions.js'
import { ActionPartChange } from '../../blueprints/context/services/PartAndPieceInstanceActionService.js'
import { wrapDefaultObject } from '@sofie-automation/corelib/dist/settings/objectWithOverrides'
import type { IBranding } from '@sofie-automation/corelib/dist/dataModel/ShowStyleBase'
import * as Infinites from '../../playout/infinites.js'
import * as TakeApi from '../../playout/take.js'
import { updateTimeline } from '../timeline/generate.js'

const syncPlayheadInfinitesForNextPartInstanceMock = vi.spyOn(Infinites, 'syncPlayheadInfinitesForNextPartInstance')
const takeNextPartMock = vi.spyOn(TakeApi, 'performTakeToNextedPart')

vi.mock('../timeline/generate')
const updateTimelineMock = vi.mocked(updateTimeline)

describe('Playout API', () => {
	describe('executeAction', () => {
		let context: MockJobContext
		let playlistId: RundownPlaylistId

		beforeEach(async () => {
			context = setupDefaultJobEnvironment()

			await setupMockShowStyleCompound(context, undefined, {
				branding: wrapDefaultObject<Record<string, IBranding>>({
					branding0: { name: 'Branding 0', config: {} },
				}),
			})

			const { playlistId: playlistId0 } = await setupDefaultRundownPlaylist(context)
			playlistId = playlistId0

			await handleActivateRundownPlaylist(context, {
				playlistId: playlistId,
				rehearsal: true,
			})
			await handleTakeNextPart(context, {
				playlistId: playlistId,
				fromPartInstanceId: null,
			})

			syncPlayheadInfinitesForNextPartInstanceMock.mockClear()
			updateTimelineMock.mockClear()
			takeNextPartMock.mockClear()
		})

		test('throws errors', async () => {
			const actionDocId = protectString<AdLibActionId>('action-id')
			const actionId = 'some-action'
			const userData = { blobby: true }

			await expect(
				handleExecuteAdlibAction(context, {
					playlistId: playlistId,
					actionDocId: actionDocId,
					actionId: actionId,
					userData: userData,
				})
			).rejects.toMatchUserError(UserErrorMessage.ActionsNotSupported)

			context.updateShowStyleBlueprint({
				executeAction: async () => {
					throw new Error('action execution threw')
				},
			})

			await expect(
				handleExecuteAdlibAction(context, {
					playlistId,
					actionDocId,
					actionId,
					userData,
				})
			).rejects.toMatchUserError(UserErrorMessage.InternalError)

			expect(syncPlayheadInfinitesForNextPartInstanceMock).toHaveBeenCalledTimes(0)
			expect(updateTimelineMock).toHaveBeenCalledTimes(0)
		})

		/** The Branding of the current and next PartInstances */
		async function getSelectedBrandings(): Promise<Array<string | null | undefined>> {
			const playlist = (await context.mockCollections.RundownPlaylists.findOne(playlistId)) as DBRundownPlaylist
			const partInstances = await Promise.all(
				[playlist.currentPartInfo, playlist.nextPartInfo].map(async (info) =>
					info ? context.mockCollections.PartInstances.findOne(info.partInstanceId) : undefined
				)
			)
			return partInstances.map((partInstance) => partInstance?.brandingId)
		}

		test('setBranding', async () => {
			context.updateShowStyleBlueprint({
				executeAction: async (context0) => {
					const context = context0 as ActionExecutionContext

					// Nothing is selected before the action runs
					if (context.getCurrentBranding() !== null) throw new Error('currentBranding started wrong')
					if (context.getNextBranding() !== null) throw new Error('nextBranding started wrong')

					await context.setBranding('both', 'branding0')

					if (context.getCurrentBranding()?._id !== 'branding0')
						throw new Error('currentBranding was not set')
					if (context.getNextBranding()?.name !== 'Branding 0')
						throw new Error('nextBranding was not resolved')
				},
			})

			await handleExecuteAdlibAction(context, {
				playlistId,
				actionDocId: protectString<AdLibActionId>('action-id'),
				actionId: 'some-action',
				userData: {},
			})

			await expect(getSelectedBrandings()).resolves.toEqual(['branding0', 'branding0'])

			// The Branding may be used when generating the timeline
			expect(updateTimelineMock).toHaveBeenCalledTimes(1)
		})

		test('setBranding rejects an unknown Branding', async () => {
			context.updateShowStyleBlueprint({
				executeAction: async (context0) => {
					const context = context0 as ActionExecutionContext

					const setBranding = context.setBranding('both', 'not-a-branding')
					await expect(setBranding).rejects.toThrow(
						'Branding "not-a-branding" does not exist in the ShowStyle'
					)
					await expect(setBranding).rejects.toMatchUserError(UserErrorMessage.ValidationFailed)
					await expect(setBranding).rejects.toMatchObject({ errorCode: 400 })

					// null is always a valid selection
					await context.setBranding('both', null)
				},
			})

			await handleExecuteAdlibAction(context, {
				playlistId,
				actionDocId: protectString<AdLibActionId>('action-id'),
				actionId: 'some-action',
				userData: {},
			})

			await expect(getSelectedBrandings()).resolves.toEqual([null, null])
		})

		test('setBranding rejects an id inherited from Object, and an invalid target', async () => {
			context.updateShowStyleBlueprint({
				executeAction: async (context0) => {
					const context = context0 as ActionExecutionContext

					await expect(context.setBranding('both', 'constructor')).rejects.toThrow(
						'Branding "constructor" does not exist in the ShowStyle'
					)
					await expect(context.setBranding('both', 123 as any)).rejects.toThrow(
						'Branding "123" does not exist in the ShowStyle'
					)

					const setBranding = context.setBranding('all' as any, 'branding0')
					await expect(setBranding).rejects.toThrow('Branding target "all" is not valid')
					await expect(setBranding).rejects.toMatchUserError(UserErrorMessage.ValidationFailed)
				},
			})

			await handleExecuteAdlibAction(context, {
				playlistId,
				actionDocId: protectString<AdLibActionId>('action-id'),
				actionId: 'some-action',
				userData: {},
			})

			await expect(getSelectedBrandings()).resolves.toEqual([null, null])
		})

		describe('notes from executeDataStoreAction', () => {
			async function executeAction() {
				await handleExecuteAdlibAction(context, {
					playlistId,
					actionDocId: protectString<AdLibActionId>('action-id'),
					actionId: 'some-action',
					userData: {},
				})
			}
			async function getNotifications() {
				const notifications = await context.mockCollections.Notifications.findFetch({})
				return notifications.map((n) => ({
					localId: n.localId,
					category: n.category,
					message: n.cleared ? null : n.message.key,
				}))
			}

			test('a note with a localId is replaced by the next execution', async () => {
				const playlist = (await context.mockCollections.RundownPlaylists.findOne(
					playlistId
				)) as DBRundownPlaylist
				const category = `playout:${playlistId}:partInstanceNotes:${playlist.currentPartInfo?.partInstanceId}`

				let message = 'first'
				context.updateShowStyleBlueprint({
					executeDataStoreAction: async (context) => {
						context.notifyUserNote({ localId: 'a', severity: NoteSeverity.INFO, message: { key: message } })
					},
				})

				await executeAction()
				await expect(getNotifications()).resolves.toEqual([{ localId: 'a', category, message: 'first' }])

				message = 'second'
				await executeAction()
				await expect(getNotifications()).resolves.toEqual([{ localId: 'a', category, message: 'second' }])
			})

			test('are saved before returning when executeAction fails', async () => {
				const collection = context.mockCollections.Notifications
				const originalBulkWrite = collection.bulkWrite.bind(collection)
				const bulkWriteSpy = vi.spyOn(collection, 'bulkWrite').mockImplementation(async (ops) => {
					await new Promise((resolve) => setTimeout(resolve, 50))
					return originalBulkWrite(ops)
				})

				context.updateShowStyleBlueprint({
					executeDataStoreAction: async (context) => {
						context.notifyUserNote({ localId: 'a', severity: NoteSeverity.INFO, message: { key: 'A' } })
					},
					executeAction: async () => {
						throw new Error('action failed')
					},
				})

				await expect(executeAction()).rejects.toMatchUserError(UserErrorMessage.InternalError)
				expect(bulkWriteSpy).toHaveBeenCalledTimes(1)
				await expect(getNotifications()).resolves.toMatchObject([{ localId: 'a', message: 'A' }])
			})

			test('a note with a localId can be removed by executeAction', async () => {
				context.updateShowStyleBlueprint({
					executeDataStoreAction: async (context) => {
						context.notifyUserNote({ localId: 'a', severity: NoteSeverity.INFO, message: { key: 'A' } })
						context.notifyUserNote({ localId: null, severity: NoteSeverity.INFO, message: { key: 'B' } })
					},
					executeAction: async (context) => {
						context.removeUserNote('a')
					},
				})

				await executeAction()
				await expect(getNotifications()).resolves.toMatchObject([{ message: 'B' }])
			})
		})

		describe('onlyValidForBranding', () => {
			const actionDocId = protectString<AdLibActionId>('branded-action')

			async function getCurrentPartInfo(): Promise<SelectedPartInstance> {
				const playlist = (await context.mockCollections.RundownPlaylists.findOne(
					playlistId
				)) as DBRundownPlaylist
				if (!playlist.currentPartInfo) throw new Error('Playlist has no current PartInstance')
				return playlist.currentPartInfo
			}

			async function insertAction(onlyValidForBranding: string[] | undefined) {
				const currentPartInfo = await getCurrentPartInfo()
				await context.mockCollections.AdLibActions.insertOne({
					_id: actionDocId,
					rundownId: currentPartInfo.rundownId,
					partId: protectString<PartId>('part0'),
					externalId: 'branded-action',
					actionId: 'some-action',
					userData: {},
					display: { label: { key: 'Branded Action' } },
					userDataManifest: {},
					onlyValidForBranding,
				})
			}

			async function setCurrentBranding(brandingId: string | null) {
				const currentPartInfo = await getCurrentPartInfo()
				await context.mockCollections.PartInstances.update(currentPartInfo.partInstanceId, {
					$set: { brandingId },
				})
			}

			test('rejects an action hidden by the Branding', async () => {
				const executeAction = vi.fn()
				context.updateShowStyleBlueprint({ executeAction })

				await insertAction(['branding0'])

				await expect(
					handleExecuteAdlibAction(context, {
						playlistId,
						actionDocId,
						actionId: 'some-action',
						userData: {},
					})
				).rejects.toMatchUserError(UserErrorMessage.AdlibNotValidForBranding)

				expect(executeAction).toHaveBeenCalledTimes(0)
			})

			test('rejects before executeDataStoreAction', async () => {
				const executeDataStoreAction = vi.fn()
				context.updateShowStyleBlueprint({ executeDataStoreAction })

				await insertAction(['branding0'])

				await expect(
					handleExecuteAdlibAction(context, {
						playlistId,
						actionDocId,
						actionId: 'some-action',
						userData: {},
					})
				).rejects.toMatchUserError(UserErrorMessage.AdlibNotValidForBranding)

				expect(executeDataStoreAction).toHaveBeenCalledTimes(0)
			})

			test('runs an action valid for the Branding', async () => {
				const executeAction = vi.fn()
				context.updateShowStyleBlueprint({ executeAction })

				await insertAction(['branding0'])
				await setCurrentBranding('branding0')

				await handleExecuteAdlibAction(context, {
					playlistId,
					actionDocId,
					actionId: 'some-action',
					userData: {},
				})

				expect(executeAction).toHaveBeenCalledTimes(1)
			})

			test('a bucket action is unaffected', async () => {
				const executeAction = vi.fn()
				context.updateShowStyleBlueprint({ executeAction })

				await setCurrentBranding('branding0')

				const bucketActionId = protectString<BucketAdLibActionId>('bucket-action')
				await context.mockCollections.BucketAdLibActions.insertOne({
					_id: bucketActionId,
					bucketId: protectString('bucket0'),
					externalId: 'bucket-action',
					studioId: context.studioId,
					showStyleBaseId: protectString('showStyleBase0'),
					showStyleVariantId: null,
					importVersions: {
						studio: '',
						showStyleBase: '',
						showStyleVariant: '',
						blueprint: '',
						core: '',
					},
					ingestInfo: undefined,
					actionId: 'some-action',
					userData: {},
					display: { label: { key: 'Bucket Action' } },
					userDataManifest: {},
				})

				await handleExecuteAdlibAction(context, {
					playlistId,
					actionDocId: bucketActionId,
					actionId: 'some-action',
					userData: {},
				})

				expect(executeAction).toHaveBeenCalledTimes(1)
			})
		})

		test('no changes', async () => {
			context.updateShowStyleBlueprint({
				executeAction: async (context0) => {
					const context = context0 as ActionExecutionContext
					if (context.nextPartState !== ActionPartChange.NONE) throw new Error('nextPartState started wrong')
					if (context.currentPartState !== ActionPartChange.NONE)
						throw new Error('nextPartState started wrong')
				},
			})

			const actionDocId = protectString<AdLibActionId>('action-id')
			const actionId = 'some-action'
			const userData = { blobby: true }
			await handleExecuteAdlibAction(context, {
				playlistId,
				actionDocId,
				actionId,
				userData,
			})

			expect(syncPlayheadInfinitesForNextPartInstanceMock).toHaveBeenCalledTimes(0)
			expect(updateTimelineMock).toHaveBeenCalledTimes(0)
		})

		test('safe next part', async () => {
			context.updateShowStyleBlueprint({
				executeAction: async (context0) => {
					const context = context0 as ActionExecutionContext
					if (context.nextPartState !== ActionPartChange.NONE) throw new Error('nextPartState started wrong')
					if (context.currentPartState !== ActionPartChange.NONE)
						throw new Error('nextPartState started wrong')

					// @ts-ignore
					context.partAndPieceInstanceService.nextPartState = ActionPartChange.SAFE_CHANGE
				},
			})

			const actionDocId = protectString<AdLibActionId>('action-id')
			const actionId = 'some-action'
			const userData = { blobby: true }
			await handleExecuteAdlibAction(context, {
				playlistId,
				actionDocId,
				actionId,
				userData,
			})

			expect(syncPlayheadInfinitesForNextPartInstanceMock).toHaveBeenCalledTimes(1)
			expect(updateTimelineMock).toHaveBeenCalledTimes(1)
		})

		test('safe current part', async () => {
			context.updateShowStyleBlueprint({
				executeAction: async (context0) => {
					const context = context0 as ActionExecutionContext
					if (context.nextPartState !== ActionPartChange.NONE) throw new Error('nextPartState started wrong')
					if (context.currentPartState !== ActionPartChange.NONE)
						throw new Error('nextPartState started wrong')

					// @ts-ignore
					context.partAndPieceInstanceService.nextPartState = ActionPartChange.SAFE_CHANGE
				},
			})

			const actionDocId = protectString<AdLibActionId>('action-id')
			const actionId = 'some-action'
			const userData = { blobby: true }
			await handleExecuteAdlibAction(context, {
				playlistId,
				actionDocId,
				actionId,
				userData,
			})

			expect(syncPlayheadInfinitesForNextPartInstanceMock).toHaveBeenCalledTimes(1)
			expect(updateTimelineMock).toHaveBeenCalledTimes(1)
		})

		test('take after execute (true)', async () => {
			takeNextPartMock.mockImplementationOnce(async () => Promise.resolve())

			context.updateShowStyleBlueprint({
				executeAction: async (context) => {
					await context.takeAfterExecuteAction(true)
				},
			})

			const actionDocId = protectString<AdLibActionId>('action-id')
			const actionId = 'some-action'
			const userData = { blobby: true }
			await handleExecuteAdlibAction(context, {
				playlistId,
				actionDocId,
				actionId,
				userData,
			})

			expect(takeNextPartMock).toHaveBeenCalledTimes(1)
		})

		test('take after execute (false)', async () => {
			takeNextPartMock.mockImplementationOnce(async () => Promise.resolve())

			context.updateShowStyleBlueprint({
				executeAction: async (context) => {
					await context.takeAfterExecuteAction(false)
				},
			})

			const actionDocId = protectString<AdLibActionId>('action-id')
			const actionId = 'some-action'
			const userData = { blobby: true }
			await handleExecuteAdlibAction(context, {
				playlistId,
				actionDocId,
				actionId,
				userData,
			})

			expect(takeNextPartMock).toHaveBeenCalledTimes(0)
		})
	})
})
