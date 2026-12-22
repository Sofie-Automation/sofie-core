/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { describe, test, expect, beforeEach } from 'vitest'
import { setupMockShowStyleCompound } from '../../__mocks__/presetCollections.js'
import { type MockJobContext, setupDefaultJobEnvironment } from '../../__mocks__/context.js'
import type { SourceLayers } from '@sofie-automation/corelib/dist/dataModel/ShowStyleBase'
import type { ReadonlyDeep } from 'type-fest'
import { protectString } from '@sofie-automation/shared-lib/dist/lib/protectedString'
import { getRandomId } from '@sofie-automation/corelib/dist/lib'
import { IBlueprintPieceType, PieceLifespan } from '@sofie-automation/blueprints-integration'
import type {
	PieceInstance,
	PieceInstancePiece,
	ResolvedPieceInstance,
} from '@sofie-automation/corelib/dist/dataModel/PieceInstance'
import { EmptyPieceTimelineObjectsBlob } from '@sofie-automation/corelib/dist/dataModel/Piece'
import {
	createPartCurrentTimes,
	type PartCurrentTimes,
	processAndPrunePieceInstanceTimings,
	resolvePrunedPieceInstance,
} from '@sofie-automation/corelib/dist/playout/processAndPrune'
import {
	getResolvedPiecesForCurrentPartInstance,
	getResolvedPiecesForPartInstancesOnTimeline,
} from '../resolvedPieces.js'
import type { PlayoutPartInstanceModel } from '../model/PlayoutPartInstanceModel.js'
import type { SelectedPartInstanceTimelineInfo } from '../timeline/generate.js'
import type { DBPartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import { setupPieceInstanceInfiniteProperties } from '../pieces.js'
import { getPartTimingsOrDefaults, type PartCalculatedTimings } from '@sofie-automation/corelib/dist/playout/timings'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import type {
	PartId,
	PartInstanceId,
	PieceInstanceId,
	RundownId,
	RundownPlaylistActivationId,
	SegmentPlayoutId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'

describe('Resolved Pieces', () => {
	let context: MockJobContext
	let sourceLayers: ReadonlyDeep<SourceLayers>

	beforeEach(async () => {
		context = setupDefaultJobEnvironment()

		const showStyle = await setupMockShowStyleCompound(context)
		sourceLayers = showStyle.sourceLayers
	})

	type StrippedResult = (Pick<ResolvedPieceInstance, 'resolvedStart' | 'resolvedDuration'> & {
		_id: PieceInstanceId
	})[]
	function stripResult(result: ResolvedPieceInstance[]): StrippedResult {
		return result
			.map((resolvedPiece) => ({
				_id: resolvedPiece.instance._id,
				resolvedStart: resolvedPiece.resolvedStart,
				resolvedDuration: resolvedPiece.resolvedDuration,
			}))
			.sort((a, b) => a.resolvedStart - b.resolvedStart)
	}

	function createPieceInstance(
		sourceLayerId: string,
		enable: PieceInstancePiece['enable'],
		piecePartial?: Partial<
			Pick<
				PieceInstancePiece,
				| 'lifespan'
				| 'virtual'
				| 'prerollDuration'
				| 'postrollDuration'
				| 'onlyValidForBranding'
				| 'branding'
				| 'pieceType'
			>
		>,
		instancePartial?: Partial<Pick<PieceInstance, 'userDuration'>>
	): PieceInstance {
		const piece: PieceInstance = {
			_id: getRandomId(),
			playlistActivationId: protectString<RundownPlaylistActivationId>(''),
			rundownId: protectString<RundownId>(''),
			partInstanceId: protectString<PartInstanceId>(''),
			disabled: false,
			piece: {
				_id: getRandomId(),
				externalId: '',
				startPartId: protectString<PartId>(''),
				invalid: false,
				name: '',
				content: {},
				pieceType: piecePartial?.pieceType ?? IBlueprintPieceType.Normal,
				sourceLayerId,
				outputLayerId: '',
				lifespan: piecePartial?.lifespan ?? PieceLifespan.WithinPart,
				enable,
				virtual: piecePartial?.virtual ?? false,
				timelineObjectsString: EmptyPieceTimelineObjectsBlob,
				onlyValidForBranding: piecePartial?.onlyValidForBranding,
				branding: piecePartial?.branding,
			},
			userDuration: instancePartial?.userDuration,
		}

		if (piece.piece.lifespan !== PieceLifespan.WithinPart) {
			setupPieceInstanceInfiniteProperties(piece)
		}

		return piece
	}

	describe('getResolvedPiecesForCurrentPartInstance', () => {
		function getResolvedPiecesInner(
			sourceLayers: SourceLayers,
			nowInPart: number | null,
			pieceInstances: PieceInstance[]
		): ResolvedPieceInstance[] {
			const partTimes = createPartCurrentTimes(5000, nowInPart)
			const preprocessedPieces = processAndPrunePieceInstanceTimings(sourceLayers, pieceInstances, partTimes)
			return preprocessedPieces.map((instance) => resolvePrunedPieceInstance(partTimes, instance))
		}

		test('simple single piece', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece0 = createPieceInstance(sourceLayerId, { start: 0 })

			const resolvedPieces = getResolvedPiecesInner(sourceLayers, null, [piece0])

			expect(stripResult(resolvedPieces)).toEqual([
				{
					_id: piece0._id,
					resolvedStart: 0,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('non-overlapping simple pieces', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece0 = createPieceInstance(sourceLayerId, { start: 1000, duration: 2000 })
			const piece1 = createPieceInstance(sourceLayerId, { start: 4000 })

			const resolvedPieces = getResolvedPiecesInner(sourceLayers, null, [piece0, piece1])

			expect(stripResult(resolvedPieces)).toEqual([
				{
					_id: piece0._id,
					resolvedStart: 1000,
					resolvedDuration: 2000,
				},
				{
					_id: piece1._id,
					resolvedStart: 4000,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('overlapping simple pieces', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece0 = createPieceInstance(sourceLayerId, { start: 1000, duration: 8000 })
			const piece1 = createPieceInstance(sourceLayerId, { start: 4000 })

			const resolvedPieces = getResolvedPiecesInner(sourceLayers, null, [piece0, piece1])

			expect(stripResult(resolvedPieces)).toEqual([
				{
					_id: piece0._id,
					resolvedStart: 1000,
					resolvedDuration: 3000,
				},
				{
					_id: piece1._id,
					resolvedStart: 4000,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('colliding infinites', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece0 = createPieceInstance(
				sourceLayerId,
				{ start: 1000 },
				{ lifespan: PieceLifespan.OutOnRundownEnd }
			)
			const piece1 = createPieceInstance(
				sourceLayerId,
				{ start: 4000 },
				{ lifespan: PieceLifespan.OutOnSegmentEnd }
			)
			const piece2 = createPieceInstance(sourceLayerId, { start: 8000, duration: 2000 })

			const resolvedPieces = getResolvedPiecesInner(sourceLayers, null, [piece0, piece1, piece2])

			expect(stripResult(resolvedPieces)).toEqual([
				{
					_id: piece0._id,
					resolvedStart: 1000,
					resolvedDuration: undefined,
				},
				{
					_id: piece1._id,
					resolvedStart: 4000,
					resolvedDuration: undefined,
				},
				{
					_id: piece2._id,
					resolvedStart: 8000,
					resolvedDuration: 2000,
				},
			] satisfies StrippedResult)
		})

		test('stopped by virtual', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece0 = createPieceInstance(
				sourceLayerId,
				{ start: 1000 },
				{ lifespan: PieceLifespan.OutOnRundownEnd }
			)
			const piece1 = createPieceInstance(
				sourceLayerId,
				{ start: 4000 },
				{ lifespan: PieceLifespan.OutOnRundownEnd, virtual: true }
			)

			const resolvedPieces = getResolvedPiecesInner(sourceLayers, null, [piece0, piece1])

			expect(stripResult(resolvedPieces)).toEqual([
				{
					_id: piece0._id,
					resolvedStart: 1000,
					resolvedDuration: 3000,
				},
			] satisfies StrippedResult)
		})

		test('part not playing, timed interacts with "now"', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece0 = createPieceInstance(sourceLayerId, { start: 1000 })
			const piece1 = createPieceInstance(sourceLayerId, { start: 'now' }, { virtual: true })

			const resolvedPieces = getResolvedPiecesInner(sourceLayers, null, [piece0, piece1])

			expect(stripResult(resolvedPieces)).toEqual([
				{
					_id: piece1._id,
					resolvedStart: 0,
					resolvedDuration: 1000,
				},
				{
					_id: piece0._id,
					resolvedStart: 1000,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('part is playing, timed interacts with "now"', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece0 = createPieceInstance(sourceLayerId, { start: 1000 })
			const piece1 = createPieceInstance(sourceLayerId, { start: 'now' }, { virtual: true })

			const resolvedPieces = getResolvedPiecesInner(sourceLayers, 2500, [piece0, piece1])

			expect(stripResult(resolvedPieces)).toEqual([
				{
					_id: piece0._id,
					resolvedStart: 1000,
					resolvedDuration: 1500,
				},
				{
					_id: piece1._id,
					resolvedStart: 2500,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('userDuration.endRelativeToPart', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece0 = createPieceInstance(
				sourceLayerId,
				{ start: 1000 },
				{},
				{
					userDuration: {
						endRelativeToPart: 2000,
					},
				}
			)

			const resolvedPieces = getResolvedPiecesInner(sourceLayers, 2500, [piece0])

			expect(stripResult(resolvedPieces)).toEqual([
				{
					_id: piece0._id,
					resolvedStart: 1000,
					resolvedDuration: 1000,
				},
			] satisfies StrippedResult)
		})

		test('preroll has no effect', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece0 = createPieceInstance(
				sourceLayerId,
				{ start: 1000 },
				{
					prerollDuration: 500,
				}
			)

			const resolvedPieces = getResolvedPiecesInner(sourceLayers, null, [piece0])

			expect(stripResult(resolvedPieces)).toEqual([
				{
					_id: piece0._id,
					resolvedStart: 1000,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('postroll has no effect', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece0 = createPieceInstance(
				sourceLayerId,
				{ start: 1000, duration: 1000 },
				{
					postrollDuration: 500,
				}
			)

			const resolvedPieces = getResolvedPiecesInner(sourceLayers, null, [piece0])

			expect(stripResult(resolvedPieces)).toEqual([
				{
					_id: piece0._id,
					resolvedStart: 1000,
					resolvedDuration: 1000,
				},
			] satisfies StrippedResult)
		})
	})

	describe('getResolvedPiecesForCurrentPartInstance branding', () => {
		/** A stub of the parts of the model which `getResolvedPiecesForCurrentPartInstance` reads */
		function createPartInstanceModel(brandingId: string | null, pieceInstances: PieceInstance[]) {
			return {
				partInstance: { brandingId, timings: undefined } as ReadonlyDeep<DBPartInstance>,
				pieceInstances: pieceInstances.map((pieceInstance) => ({ pieceInstance })),
			} as unknown as PlayoutPartInstanceModel
		}

		test('pieces hidden by the Branding are not resolved', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const pieceAlways = createPieceInstance(sourceLayerId, { start: 0 })
			const pieceA = createPieceInstance(sourceLayerId, { start: 1000 }, { onlyValidForBranding: ['brandingA'] })
			const pieceB = createPieceInstance(sourceLayerId, { start: 2000 }, { onlyValidForBranding: ['brandingB'] })

			const resolvedPieces = getResolvedPiecesForCurrentPartInstance(
				context,
				sourceLayers,
				createPartInstanceModel('brandingA', [pieceAlways, pieceA, pieceB]),
				5000
			)

			expect(stripResult(resolvedPieces)).toEqual([
				// pieceAlways is capped by pieceA starting on the same layer, rather than by the hidden pieceB
				{ _id: pieceAlways._id, resolvedStart: 0, resolvedDuration: 1000 },
				{ _id: pieceA._id, resolvedStart: 1000, resolvedDuration: undefined },
			] satisfies StrippedResult)
		})

		test('with no Branding selected, only the unlimited pieces are resolved', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]

			const pieceAlways = createPieceInstance(sourceLayerId, { start: 0 })
			const pieceA = createPieceInstance(sourceLayerId, { start: 1000 }, { onlyValidForBranding: ['brandingA'] })

			const resolvedPieces = getResolvedPiecesForCurrentPartInstance(
				context,
				sourceLayers,
				createPartInstanceModel(null, [pieceAlways, pieceA]),
				5000
			)

			expect(stripResult(resolvedPieces)).toEqual([
				{ _id: pieceAlways._id, resolvedStart: 0, resolvedDuration: undefined },
			] satisfies StrippedResult)
		})
	})

	describe('getResolvedPiecesForPartInstancesOnTimeline', () => {
		function createPartInstance(
			partProps?: Partial<
				Pick<DBPart, 'autoNext' | 'expectedDuration' | 'outTransition' | 'availablePostrollDuration'>
			>
		): DBPartInstance {
			return {
				_id: getRandomId(),
				rundownId: protectString<RundownId>(''),
				segmentId: protectString(''),
				playlistActivationId: protectString<RundownPlaylistActivationId>(''),
				segmentPlayoutId: protectString<SegmentPlayoutId>(''),
				rehearsal: false,

				takeCount: 0,
				brandingId: null,

				part: {
					_id: getRandomId(),
					_rank: 0,
					rundownId: protectString<RundownId>(''),
					segmentId: protectString(''),
					externalId: '',
					title: '',

					expectedDurationWithTransition: undefined,

					...partProps,
				},
			}
		}

		function createPartInstanceInfo(
			partTimes: PartCurrentTimes,
			// partStarted: number,
			// nowInPart: number,
			partInstance: DBPartInstance,
			currentPieces: PieceInstance[]
		): SelectedPartInstanceTimelineInfo {
			const pieceInstances = processAndPrunePieceInstanceTimings(sourceLayers, currentPieces, partTimes)

			return {
				partInstance,
				pieceInstances,
				partTimes,
				// Approximate `calculatedTimings`, for the partInstances which already have it cached
				calculatedTimings: getPartTimingsOrDefaults(partInstance, pieceInstances),
				regenerateTimelineAt: undefined,
			}
		}

		test('simple part scenario', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const now = 990000
			const partTimes = createPartCurrentTimes(now, now)

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })
			const currentPartInfo = createPartInstanceInfo(partTimes, createPartInstance(), [piece001])

			const resolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{ previous: [], current: currentPartInfo },
				now
			)

			expect(stripResult(resolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: now,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('single piece stopped by virtual now', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })

			// insert a virtual piece on the same layer
			const virtualPiece = createPieceInstance(
				sourceLayerId,
				{ start: 'now' },
				{
					virtual: true,
				}
			)

			const now = 990000
			const partTimes = createPartCurrentTimes(now, now - 2000)

			const currentPartInfo = createPartInstanceInfo(partTimes, createPartInstance(), [piece001, virtualPiece])

			// Check the result
			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{ previous: [], current: currentPartInfo },
				now
			)
			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: partTimes.partStartTime!,
					resolvedDuration: partTimes.nowInPart,
				},
				{
					// TODO - this object should not be present?
					_id: virtualPiece._id,
					resolvedStart: now,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('single piece stopped by timed now', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })

			// insert a virtual piece on the same layer
			const virtualPiece = createPieceInstance(
				sourceLayerId,
				{ start: 7000 },
				{
					virtual: true,
				}
			)

			const now = 990000
			const partTimes = createPartCurrentTimes(now, now - 2000)

			const currentPartInfo = createPartInstanceInfo(partTimes, createPartInstance(), [piece001, virtualPiece])

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{ previous: [], current: currentPartInfo },
				now
			)
			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: partTimes.partStartTime!,
					resolvedDuration: 7000,
				},
				{
					// TODO - this object should not be present?
					_id: virtualPiece._id,
					resolvedStart: partTimes.partStartTime! + 7000,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('single piece with zero length', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0, duration: 0 })

			const now = 990000
			const partTimes = createPartCurrentTimes(now, now - 2000)

			const currentPartInfo = createPartInstanceInfo(partTimes, createPartInstance(), [piece001])

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{ previous: [], current: currentPartInfo },
				now
			)
			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: partTimes.partStartTime!,
					resolvedDuration: 0,
				},
			] satisfies StrippedResult)
		})

		test('within part overriding infinite for period', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 3000, duration: 2500 })

			const infinite1 = createPieceInstance(
				sourceLayerId,
				{ start: 1000 },
				{
					lifespan: PieceLifespan.OutOnSegmentEnd,
				}
			)
			const infinite2 = createPieceInstance(
				sourceLayerId,
				{ start: 5000 },
				{
					lifespan: PieceLifespan.OutOnSegmentEnd,
				}
			)

			const now = 990000
			const partTimes = createPartCurrentTimes(now, now - 2000)

			const currentPartInfo = createPartInstanceInfo(partTimes, createPartInstance(), [
				piece001,
				infinite1,
				infinite2,
			])

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{ previous: [], current: currentPartInfo },
				now
			)
			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: infinite1._id,
					resolvedStart: partTimes.partStartTime! + 1000,
					resolvedDuration: 4000,
				},
				{
					_id: piece001._id,
					resolvedStart: partTimes.partStartTime! + 3000,
					resolvedDuration: 2000,
				},
				{
					_id: infinite2._id,
					resolvedStart: partTimes.partStartTime! + 5000,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('userDuration.endRelativeToPart', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(
				sourceLayerId,
				{ start: 3000 },
				{},
				{
					userDuration: {
						endRelativeToPart: 4200,
					},
				}
			)

			const now = 990000
			const partTimes = createPartCurrentTimes(now, now - 2000)

			const currentPartInfo = createPartInstanceInfo(partTimes, createPartInstance(), [piece001])

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{ previous: [], current: currentPartInfo },
				now
			)
			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: partTimes.partStartTime! + 3000,
					resolvedDuration: 1200,
				},
			] satisfies StrippedResult)
		})

		test('basic previousPart', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })

			const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

			const now = 990000
			const currentPartTimes = createPartCurrentTimes(now, now - 2000)
			const previousPartTimes = createPartCurrentTimes(now, now - 7000)

			const previousPartInfo = createPartInstanceInfo(previousPartTimes, createPartInstance(), [piece001])

			const currentPartInfo = createPartInstanceInfo(currentPartTimes, createPartInstance(), [piece010])

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{
					current: currentPartInfo,
					previous: [previousPartInfo],
				},
				now
			)
			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: previousPartTimes.partStartTime!,
					resolvedDuration: 5000,
				},
				{
					_id: piece010._id,
					resolvedStart: currentPartTimes.partStartTime!,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('previousPart with ending infinite', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })

			const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

			const cappedInfinitePiece = createPieceInstance(
				sourceLayerId,
				{ start: 1000 },
				{
					lifespan: PieceLifespan.OutOnSegmentEnd,
				}
			)

			const now = 990000
			const currentPartTimes = createPartCurrentTimes(now, now - 2000)
			const previousPartTimes = createPartCurrentTimes(now, now - 7000)

			const previousPartInfo = createPartInstanceInfo(previousPartTimes, createPartInstance(), [
				piece001,
				cappedInfinitePiece,
			])

			const currentPartInfo = createPartInstanceInfo(currentPartTimes, createPartInstance(), [piece010])

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{
					current: currentPartInfo,
					previous: [previousPartInfo],
				},
				now
			)
			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: previousPartTimes.partStartTime!,
					resolvedDuration: 1000,
				},
				{
					_id: cappedInfinitePiece._id,
					resolvedStart: previousPartTimes.partStartTime! + 1000,
					resolvedDuration: 4000,
				},
				{
					_id: piece010._id,
					resolvedStart: currentPartTimes.partStartTime!,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('previousPart with continuing infinite', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })

			const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

			const startingInfinitePiece = createPieceInstance(
				sourceLayerId,
				{ start: 1000 },
				{
					lifespan: PieceLifespan.OutOnSegmentEnd,
				}
			)

			const continuingInfinitePiece = createPieceInstance(
				sourceLayerId,
				{ start: 0 },
				{
					lifespan: PieceLifespan.OutOnSegmentEnd,
				},
				{
					userDuration: {
						endRelativeToPart: 5400,
					},
				}
			)
			continuingInfinitePiece.infinite = {
				...startingInfinitePiece.infinite!,
				fromPreviousPart: true,
				infiniteInstanceIndex: 1,
			}

			const now = 990000
			const currentPartTimes = createPartCurrentTimes(now, now - 2000)
			const previousPartTimes = createPartCurrentTimes(now, now - 7000)

			const previousPartInfo = createPartInstanceInfo(previousPartTimes, createPartInstance(), [
				piece001,
				startingInfinitePiece,
			])

			const currentPartInfo = createPartInstanceInfo(currentPartTimes, createPartInstance(), [
				piece010,
				continuingInfinitePiece,
			])

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{
					current: currentPartInfo,
					previous: [previousPartInfo],
				},
				now
			)
			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: previousPartTimes.partStartTime!,
					resolvedDuration: 1000,
				},
				{
					_id: continuingInfinitePiece._id,
					resolvedStart: previousPartTimes.partStartTime! + 1000,
					resolvedDuration: 9400,
				},
				{
					_id: piece010._id,
					resolvedStart: currentPartTimes.partStartTime!,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('basic nextPart', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })

			const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

			const now = 990000
			const currentPartTimes = createPartCurrentTimes(now, now - 2000)
			const currentPartLength = 13000
			const nextPartTimes = createPartCurrentTimes(now, currentPartTimes.partStartTime! + currentPartLength)

			const currentPartInfo = createPartInstanceInfo(
				currentPartTimes,
				createPartInstance({
					autoNext: true,
					expectedDuration: currentPartLength,
				}),
				[piece001]
			)

			const nextPartInfo = createPartInstanceInfo(nextPartTimes, createPartInstance(), [piece010])

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{
					previous: [],
					current: currentPartInfo,
					next: nextPartInfo,
				},
				now
			)
			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: currentPartTimes.partStartTime!,
					resolvedDuration: currentPartLength,
				},
				{
					_id: piece010._id,
					resolvedStart: nextPartTimes.partStartTime!,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('nextPart with ending infinite', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })

			const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

			const cappedInfinitePiece = createPieceInstance(
				sourceLayerId,
				{ start: 1000 },
				{
					lifespan: PieceLifespan.OutOnSegmentEnd,
				}
			)

			const now = 990000
			const currentPartTimes = createPartCurrentTimes(now, now - 2000)
			const currentPartLength = 13000
			const nextPartTimes = createPartCurrentTimes(now, currentPartTimes.partStartTime! + currentPartLength)

			const currentPartInfo = createPartInstanceInfo(
				currentPartTimes,
				createPartInstance({
					autoNext: true,
					expectedDuration: currentPartLength,
				}),
				[piece001, cappedInfinitePiece]
			)

			const nextPartInfo = createPartInstanceInfo(nextPartTimes, createPartInstance(), [piece010])

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{
					previous: [],
					current: currentPartInfo,
					next: nextPartInfo,
				},
				now
			)

			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: currentPartTimes.partStartTime!,
					resolvedDuration: 1000,
				},
				{
					_id: cappedInfinitePiece._id,
					resolvedStart: currentPartTimes.partStartTime! + 1000,
					resolvedDuration: currentPartLength - 1000,
				},
				{
					_id: piece010._id,
					resolvedStart: nextPartTimes.partStartTime!,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('nextPart with continuing infinite', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })

			const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

			const startingInfinitePiece = createPieceInstance(
				sourceLayerId,
				{ start: 1000 },
				{
					lifespan: PieceLifespan.OutOnSegmentEnd,
				}
			)
			const continuingInfinitePiece = createPieceInstance(
				sourceLayerId,
				{ start: 0 },
				{
					lifespan: PieceLifespan.OutOnSegmentEnd,
				},
				{
					userDuration: {
						endRelativeToPart: 3400,
					},
				}
			)

			continuingInfinitePiece.infinite = {
				...startingInfinitePiece.infinite!,
				fromPreviousPart: true,
				infiniteInstanceIndex: 1,
			}

			const now = 990000
			const currentPartTimes = createPartCurrentTimes(now, now - 2000)
			const currentPartLength = 13000
			const nextPartTimes = createPartCurrentTimes(now, currentPartTimes.partStartTime! + currentPartLength)

			const currentPartInfo = createPartInstanceInfo(
				currentPartTimes,
				createPartInstance({
					autoNext: true,
					expectedDuration: currentPartLength,
				}),
				[piece001, startingInfinitePiece]
			)

			const nextPartInfo = createPartInstanceInfo(nextPartTimes, createPartInstance(), [
				piece010,
				continuingInfinitePiece,
			])

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{
					previous: [],
					current: currentPartInfo,
					next: nextPartInfo,
				},
				now
			)

			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: currentPartTimes.partStartTime!,
					resolvedDuration: 1000,
				},
				{
					_id: startingInfinitePiece._id,
					resolvedStart: currentPartTimes.partStartTime! + 1000,
					resolvedDuration: currentPartLength - 1000 + 3400,
				},
				{
					_id: piece010._id,
					resolvedStart: nextPartTimes.partStartTime!,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('two previous parts: each is capped at the start of the part that followed it', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			// Timeline:   prev1 starts  |  prev0 starts  |  current starts  |  now
			//             t=1000         t=5000           t=8000             t=10000
			const now = 10000
			const currentStarted = 8000
			const prev0Started = 5000
			const prev1Started = 1000

			const piecePrev1 = createPieceInstance(sourceLayerId, { start: 0 })
			const piecePrev0 = createPieceInstance(sourceLayerId, { start: 0 })
			const pieceCurrent = createPieceInstance(sourceLayerId, { start: 0 })

			const prev1Times = createPartCurrentTimes(now, prev1Started)
			const prev0Times = createPartCurrentTimes(now, prev0Started)
			const currentTimes = createPartCurrentTimes(now, currentStarted)

			const prev1Info = createPartInstanceInfo(prev1Times, createPartInstance(), [piecePrev1])
			const prev0Info = createPartInstanceInfo(prev0Times, createPartInstance(), [piecePrev0])
			const currentInfo = createPartInstanceInfo(currentTimes, createPartInstance(), [pieceCurrent])

			const resolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				// most-recent previous first
				{ previous: [prev0Info, prev1Info], current: currentInfo },
				now
			)

			expect(stripResult(resolvedPieces)).toEqual([
				{
					_id: piecePrev1._id,
					// prev1 is capped at prev0.partStarted
					resolvedStart: prev1Times.partStartTime!,
					resolvedDuration: prev0Started - prev1Started, // 4000
				},
				{
					_id: piecePrev0._id,
					// prev0 is capped at currentStarted
					resolvedStart: prev0Times.partStartTime!,
					resolvedDuration: currentStarted - prev0Started, // 3000
				},
				{
					_id: pieceCurrent._id,
					resolvedStart: currentTimes.partStartTime!,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('two previous parts: piece in older previous ending before cap is not extended', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			// Timeline:   prev1 starts  |  prev0 starts  |  current starts  |  now
			//             t=1000         t=5000           t=8000             t=10000
			const now = 10000
			const currentStarted = 8000
			const prev0Started = 5000
			const prev1Started = 1000

			// Short piece: ends at t=2000, well before prev0 starts at t=5000
			const shortPiece = createPieceInstance(sourceLayerId, { start: 0, duration: 2000 })
			const piecePrev0 = createPieceInstance(sourceLayerId, { start: 0 })
			const pieceCurrent = createPieceInstance(sourceLayerId, { start: 0 })

			const prev1Times = createPartCurrentTimes(now, prev1Started)
			const prev0Times = createPartCurrentTimes(now, prev0Started)
			const currentTimes = createPartCurrentTimes(now, currentStarted)

			const prev1Info = createPartInstanceInfo(prev1Times, createPartInstance(), [shortPiece])
			const prev0Info = createPartInstanceInfo(prev0Times, createPartInstance(), [piecePrev0])
			const currentInfo = createPartInstanceInfo(currentTimes, createPartInstance(), [pieceCurrent])

			const resolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{ previous: [prev0Info, prev1Info], current: currentInfo },
				now
			)

			expect(stripResult(resolvedPieces)).toEqual([
				{
					_id: shortPiece._id,
					resolvedStart: prev1Times.partStartTime!,
					resolvedDuration: 2000, // not extended to cap (cap=4000) — piece ends naturally before cap
				},
				{
					_id: piecePrev0._id,
					resolvedStart: prev0Times.partStartTime!,
					resolvedDuration: currentStarted - prev0Started, // 3000
				},
				{
					_id: pieceCurrent._id,
					resolvedStart: currentTimes.partStartTime!,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('nextPart keepalive does not shorten current part resolved duration', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })
			const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

			const now = 990000
			const currentPartTimes = createPartCurrentTimes(now, now - 2000)
			const currentPartLength = 13000

			const currentPartInfo = createPartInstanceInfo(
				currentPartTimes,
				createPartInstance({
					autoNext: true,
					expectedDuration: currentPartLength,
				}),
				[piece001]
			)

			const nextPartInfo = createPartInstanceInfo(
				createPartCurrentTimes(now, currentPartTimes.partStartTime! + currentPartLength),
				createPartInstance(),
				[piece010]
			)
			nextPartInfo.calculatedTimings = {
				...nextPartInfo.calculatedTimings,
				fromPartRemaining: 2000,
				fromPartKeepalive: 2000,
				fromPartPostroll: 0,
			}

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{
					previous: [],
					current: currentPartInfo,
					next: nextPartInfo,
				},
				now
			)

			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: currentPartTimes.partStartTime!,
					resolvedDuration: currentPartLength,
				},
				{
					_id: piece010._id,
					resolvedStart: currentPartTimes.partStartTime! + currentPartLength - 2000,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('nextPart outTransition does not shorten current part resolved duration', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })
			const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

			const now = 990000
			const currentPartTimes = createPartCurrentTimes(now, now - 2000)
			const currentPartLength = 13000

			const currentPartInfo = createPartInstanceInfo(
				currentPartTimes,
				createPartInstance({
					autoNext: true,
					expectedDuration: currentPartLength,
					outTransition: { type: 'additive', duration: 1200 },
				}),
				[piece001]
			)

			const nextPartInfo = createPartInstanceInfo(
				createPartCurrentTimes(now, currentPartTimes.partStartTime! + currentPartLength),
				createPartInstance(),
				[piece010]
			)
			nextPartInfo.calculatedTimings = {
				...nextPartInfo.calculatedTimings,
				fromPartRemaining: 1200,
				fromPartKeepalive: 0,
				fromPartPostroll: 0,
			}

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{
					previous: [],
					current: currentPartInfo,
					next: nextPartInfo,
				},
				now
			)

			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: currentPartTimes.partStartTime!,
					resolvedDuration: currentPartLength,
				},
				{
					_id: piece010._id,
					resolvedStart: currentPartTimes.partStartTime! + currentPartLength - 1200,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('nextPart autoNextOutTransition replaces the additive outTransition extension', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })
			const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

			const now = 990000
			const currentPartTimes = createPartCurrentTimes(now, now - 2000)
			const currentPartLength = 13000

			const currentPartInfo = createPartInstanceInfo(
				currentPartTimes,
				createPartInstance({
					autoNext: true,
					expectedDuration: currentPartLength,
					outTransition: { type: 'additive', duration: 1200 },
					availablePostrollDuration: 5000,
				}),
				[piece001]
			)

			const nextPartInfo = createPartInstanceInfo(
				createPartCurrentTimes(now, currentPartTimes.partStartTime! + currentPartLength),
				createPartInstance(),
				[piece010]
			)
			nextPartInfo.calculatedTimings = {
				...nextPartInfo.calculatedTimings,
				fromPartRemaining: 300,
				fromPartKeepalive: 300,
				fromPartPostroll: 0,
				transitionSource: 'autoNextOutTransition',
			}

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{
					previous: [],
					current: currentPartInfo,
					next: nextPartInfo,
				},
				now
			)

			// Extended by the keepalive of the autoNextOutTransition, not the additive outTransition duration
			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: currentPartTimes.partStartTime!,
					resolvedDuration: currentPartLength + 300,
				},
				{
					_id: piece010._id,
					resolvedStart: currentPartTimes.partStartTime! + currentPartLength,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('nextPart preroll-only overlap does not extend current part resolved duration', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })
			const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

			const now = 990000
			const currentPartTimes = createPartCurrentTimes(now, now - 2000)
			const currentPartLength = 13000

			const currentPartInfo = createPartInstanceInfo(
				currentPartTimes,
				createPartInstance({
					autoNext: true,
					expectedDuration: currentPartLength,
				}),
				[piece001]
			)

			const nextPartInfo = createPartInstanceInfo(
				createPartCurrentTimes(now, currentPartTimes.partStartTime! + currentPartLength),
				createPartInstance(),
				[piece010]
			)
			nextPartInfo.calculatedTimings = {
				...nextPartInfo.calculatedTimings,
				fromPartRemaining: 1000,
				fromPartKeepalive: 0,
				fromPartPostroll: 0,
			}

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{
					previous: [],
					current: currentPartInfo,
					next: nextPartInfo,
				},
				now
			)

			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: currentPartTimes.partStartTime!,
					resolvedDuration: currentPartLength,
				},
				{
					_id: piece010._id,
					resolvedStart: currentPartTimes.partStartTime! + currentPartLength - 1000,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('nextPart keepalive is capped by availablePostrollDuration = 0', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })
			const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

			const now = 990000
			const currentPartTimes = createPartCurrentTimes(now, now - 2000)
			const currentPartLength = 13000

			const currentPartInfo = createPartInstanceInfo(
				currentPartTimes,
				createPartInstance({
					autoNext: true,
					expectedDuration: currentPartLength,
					availablePostrollDuration: 0,
				}),
				[piece001]
			)

			const nextPartInfo = createPartInstanceInfo(
				createPartCurrentTimes(now, currentPartTimes.partStartTime! + currentPartLength),
				createPartInstance(),
				[piece010]
			)
			nextPartInfo.calculatedTimings = {
				...nextPartInfo.calculatedTimings,
				fromPartRemaining: 2000,
				fromPartKeepalive: 2000,
				fromPartPostroll: 0,
			}

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{
					previous: [],
					current: currentPartInfo,
					next: nextPartInfo,
				},
				now
			)

			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: currentPartTimes.partStartTime!,
					resolvedDuration: currentPartLength,
				},
				{
					_id: piece010._id,
					resolvedStart: currentPartTimes.partStartTime! + currentPartLength - 2000,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('nextPart keepalive is capped when availablePostrollDuration is undefined', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })
			const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

			const now = 990000
			const currentPartTimes = createPartCurrentTimes(now, now - 2000)
			const currentPartLength = 13000

			const currentPartInfo = createPartInstanceInfo(
				currentPartTimes,
				createPartInstance({
					autoNext: true,
					expectedDuration: currentPartLength,
				}),
				[piece001]
			)

			const nextPartInfo = createPartInstanceInfo(
				createPartCurrentTimes(now, currentPartTimes.partStartTime! + currentPartLength),
				createPartInstance(),
				[piece010]
			)
			nextPartInfo.calculatedTimings = {
				...nextPartInfo.calculatedTimings,
				fromPartRemaining: 2000,
				fromPartKeepalive: 2000,
				fromPartPostroll: 0,
			}

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{
					previous: [],
					current: currentPartInfo,
					next: nextPartInfo,
				},
				now
			)

			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: currentPartTimes.partStartTime!,
					resolvedDuration: currentPartLength,
				},
				{
					_id: piece010._id,
					resolvedStart: currentPartTimes.partStartTime! + currentPartLength - 2000,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('nextPart keepalive is partially capped by availablePostrollDuration', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })
			const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

			const now = 990000
			const currentPartTimes = createPartCurrentTimes(now, now - 2000)
			const currentPartLength = 13000

			const currentPartInfo = createPartInstanceInfo(
				currentPartTimes,
				createPartInstance({
					autoNext: true,
					expectedDuration: currentPartLength,
					availablePostrollDuration: 700,
				}),
				[piece001]
			)

			const nextPartInfo = createPartInstanceInfo(
				createPartCurrentTimes(now, currentPartTimes.partStartTime! + currentPartLength),
				createPartInstance(),
				[piece010]
			)
			nextPartInfo.calculatedTimings = {
				...nextPartInfo.calculatedTimings,
				fromPartRemaining: 2000,
				fromPartKeepalive: 2000,
				fromPartPostroll: 0,
			}

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{
					previous: [],
					current: currentPartInfo,
					next: nextPartInfo,
				},
				now
			)

			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: currentPartTimes.partStartTime!,
					resolvedDuration: currentPartLength + 700,
				},
				{
					_id: piece010._id,
					resolvedStart: currentPartTimes.partStartTime! + currentPartLength - 1300,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		test('nextPart keepalive is not capped when availablePostrollDuration is large enough', async () => {
			const sourceLayerId = Object.keys(sourceLayers)[0]
			expect(sourceLayerId).toBeTruthy()

			const piece001 = createPieceInstance(sourceLayerId, { start: 0 })
			const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

			const now = 990000
			const currentPartTimes = createPartCurrentTimes(now, now - 2000)
			const currentPartLength = 13000

			const currentPartInfo = createPartInstanceInfo(
				currentPartTimes,
				createPartInstance({
					autoNext: true,
					expectedDuration: currentPartLength,
					availablePostrollDuration: 5000,
				}),
				[piece001]
			)

			const nextPartInfo = createPartInstanceInfo(
				createPartCurrentTimes(now, currentPartTimes.partStartTime! + currentPartLength),
				createPartInstance(),
				[piece010]
			)
			nextPartInfo.calculatedTimings = {
				...nextPartInfo.calculatedTimings,
				fromPartRemaining: 2000,
				fromPartKeepalive: 2000,
				fromPartPostroll: 0,
			}

			const simpleResolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
				context,
				{
					previous: [],
					current: currentPartInfo,
					next: nextPartInfo,
				},
				now
			)

			expect(stripResult(simpleResolvedPieces)).toEqual([
				{
					_id: piece001._id,
					resolvedStart: currentPartTimes.partStartTime!,
					resolvedDuration: currentPartLength + 2000,
				},
				{
					_id: piece010._id,
					resolvedStart: currentPartTimes.partStartTime! + currentPartLength,
					resolvedDuration: undefined,
				},
			] satisfies StrippedResult)
		})

		describe('exclusive out transitions', () => {
			const exclusiveOutTransition = {
				type: 'exclusive',
				blockTakeDuration: 0,
				partKeepaliveDuration: 500,
				nextPartContentDelayDuration: 500,
			} as const

			/** The timings of a transition using the exclusiveOutTransition, with no take offset */
			function setTransitionTimings(
				info: SelectedPartInstanceTimelineInfo,
				transitionSource: PartCalculatedTimings['transitionSource']
			) {
				info.calculatedTimings = {
					...info.calculatedTimings,
					toPartDelay: 500,
					fromPartRemaining: 500,
					fromPartKeepalive: 500,
					transitionSource,
				}
			}

			test('previous part piece is placed in the current part, and is not stopped by the keepalive', async () => {
				const sourceLayerId = Object.keys(sourceLayers)[0]
				expect(sourceLayerId).toBeTruthy()

				const piece001 = createPieceInstance(sourceLayerId, { start: 0 })
				const pieceOut = createPieceInstance(
					sourceLayerId,
					{ start: 0, duration: 2000 },
					{ pieceType: IBlueprintPieceType.OutTransition }
				)
				const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

				const now = 990000
				const currentPartTimes = createPartCurrentTimes(now, now - 200)
				const previousPartTimes = createPartCurrentTimes(now, now - 7000)

				const previousPartInfo = createPartInstanceInfo(
					previousPartTimes,
					createPartInstance({ outTransition: exclusiveOutTransition }),
					[piece001, pieceOut]
				)
				const currentPartInfo = createPartInstanceInfo(currentPartTimes, createPartInstance(), [piece010])
				setTransitionTimings(currentPartInfo, 'outTransition')

				const resolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
					context,
					{ current: currentPartInfo, previous: [previousPartInfo] },
					now
				)
				expect(stripResult(resolvedPieces)).toEqual([
					{
						_id: piece001._id,
						resolvedStart: previousPartTimes.partStartTime!,
						resolvedDuration: 6800,
					},
					{
						_id: piece010._id,
						resolvedStart: currentPartTimes.partStartTime!,
						resolvedDuration: undefined,
					},
					{
						_id: pieceOut._id,
						resolvedStart: currentPartTimes.partStartTime!,
						resolvedDuration: 2000,
					},
				] satisfies StrippedResult)
			})

			test('previous part piece is dropped when another transition was used', async () => {
				const sourceLayerId = Object.keys(sourceLayers)[0]
				expect(sourceLayerId).toBeTruthy()

				const piece001 = createPieceInstance(sourceLayerId, { start: 0 })
				const pieceOut = createPieceInstance(
					sourceLayerId,
					{ start: 0, duration: 2000 },
					{ pieceType: IBlueprintPieceType.OutTransition }
				)

				const now = 990000
				const currentPartTimes = createPartCurrentTimes(now, now - 200)
				const previousPartTimes = createPartCurrentTimes(now, now - 7000)

				const previousPartInfo = createPartInstanceInfo(
					previousPartTimes,
					createPartInstance({ outTransition: exclusiveOutTransition }),
					[piece001, pieceOut]
				)
				const currentPartInfo = createPartInstanceInfo(currentPartTimes, createPartInstance(), [])
				setTransitionTimings(currentPartInfo, 'none')

				const resolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
					context,
					{ current: currentPartInfo, previous: [previousPartInfo] },
					now
				)
				expect(stripResult(resolvedPieces).map((p) => p._id)).toEqual([piece001._id])
			})

			test('current part piece is placed in the autonexted next part', async () => {
				const sourceLayerId = Object.keys(sourceLayers)[0]
				expect(sourceLayerId).toBeTruthy()

				const piece001 = createPieceInstance(sourceLayerId, { start: 0 })
				const pieceOut = createPieceInstance(
					sourceLayerId,
					{ start: 100, duration: 2000 },
					{ pieceType: IBlueprintPieceType.OutTransition }
				)
				const piece010 = createPieceInstance(sourceLayerId, { start: 0 })

				const now = 990000
				const currentPartTimes = createPartCurrentTimes(now, now - 2000)
				const currentPartLength = 13000
				const nextPartTimes = createPartCurrentTimes(now, undefined)

				const currentPartInfo = createPartInstanceInfo(
					currentPartTimes,
					createPartInstance({
						autoNext: true,
						expectedDuration: currentPartLength,
						outTransition: exclusiveOutTransition,
						availablePostrollDuration: 500,
					}),
					[piece001, pieceOut]
				)
				const nextPartInfo = createPartInstanceInfo(nextPartTimes, createPartInstance(), [piece010])
				setTransitionTimings(nextPartInfo, 'outTransition')

				const resolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
					context,
					{ previous: [], current: currentPartInfo, next: nextPartInfo },
					now
				)

				// The keepalive extends the current part, with the next part starting at the expectedDuration
				const nextPartStart = currentPartTimes.partStartTime! + currentPartLength
				expect(stripResult(resolvedPieces)).toEqual([
					{
						_id: piece001._id,
						resolvedStart: currentPartTimes.partStartTime!,
						resolvedDuration: currentPartLength + 500,
					},
					{
						_id: piece010._id,
						resolvedStart: nextPartStart,
						resolvedDuration: undefined,
					},
					{
						_id: pieceOut._id,
						resolvedStart: nextPartStart + 100,
						resolvedDuration: 2000,
					},
				] satisfies StrippedResult)
			})

			test('current part piece is not placed without an autonext', async () => {
				const sourceLayerId = Object.keys(sourceLayers)[0]
				expect(sourceLayerId).toBeTruthy()

				const piece001 = createPieceInstance(sourceLayerId, { start: 0 })
				const pieceOut = createPieceInstance(
					sourceLayerId,
					{ start: 0, duration: 2000 },
					{ pieceType: IBlueprintPieceType.OutTransition }
				)

				const now = 990000
				const currentPartTimes = createPartCurrentTimes(now, now - 2000)
				const currentPartInfo = createPartInstanceInfo(
					currentPartTimes,
					createPartInstance({ outTransition: exclusiveOutTransition }),
					[piece001, pieceOut]
				)
				const nextPartInfo = createPartInstanceInfo(
					createPartCurrentTimes(now, undefined),
					createPartInstance(),
					[]
				)
				setTransitionTimings(nextPartInfo, 'outTransition')

				const resolvedPieces = getResolvedPiecesForPartInstancesOnTimeline(
					context,
					{ previous: [], current: currentPartInfo, next: nextPartInfo },
					now
				)
				expect(stripResult(resolvedPieces).map((p) => p._id)).toEqual([piece001._id])
			})
		})
	})
})
