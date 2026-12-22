import { describe, test, expect, beforeAll, vi } from 'vitest'
import type { AdLibPiece } from '@sofie-automation/corelib/dist/dataModel/AdLibPiece'
import type { PartId, PieceId, RundownId, SegmentId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import type { Piece } from '@sofie-automation/corelib/dist/dataModel/Piece'
import { literal } from '@sofie-automation/corelib/dist/lib'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { defaultPart, defaultPiece, defaultAdLibPiece } from '../../__mocks__/defaultCollectionObjects.js'
import { LAYER_IDS } from '../../__mocks__/presetCollections.js'
import { ExpectedPackage, PieceLifespan, type VTContent } from '@sofie-automation/blueprints-integration'
import { updateExpectedMediaAndPlayoutItemsForPartModel } from '../expectedPackages.js'
import { type MockJobContext, setupDefaultJobEnvironment } from '../../__mocks__/context.js'
import type { ReadonlyDeep } from 'type-fest'
import type { IngestPartModel } from '../model/IngestPartModel.js'

describe('Expected Playout Items', () => {
	let context: MockJobContext
	beforeAll(async () => {
		context = setupDefaultJobEnvironment()
	})

	const getExpectedPackage = (id: string, filePath: string) => {
		return literal<ExpectedPackage.ExpectedPackageMediaFile>({
			_id: id,
			layers: ['layer0'],
			contentVersionHash: 'abc',
			type: ExpectedPackage.PackageType.MEDIA_FILE,
			content: {
				filePath: filePath,
			},
			version: {},
			sources: [
				{
					containerId: 'source0',
					accessors: {},
				},
			],
			sideEffect: {},
		})
	}

	function getMockPartContent() {
		const mockBase = '\\RAZ_DWA_TRZY\\C\\'
		const mockFileName0 = 'mockFileName0'
		const mockPath0 = mockBase + mockFileName0
		const mockFileName1 = 'mockFileName1'
		const mockPath1 = mockBase + mockFileName1

		const part: ReadonlyDeep<DBPart> = literal<DBPart>({
			...defaultPart(
				protectString<PartId>('mockPart0'),
				protectString<RundownId>(''),
				protectString<SegmentId>('')
			),
			_rank: 1,
			title: '',
		})

		const pieces: ReadonlyDeep<Piece>[] = [
			literal<Piece>({
				...defaultPiece(
					protectString<PieceId>('mockPiece0'),
					protectString<RundownId>(''),
					protectString<SegmentId>(''),
					protectString<PartId>('mockPart0')
				),
				name: '',
				outputLayerId: LAYER_IDS.OUTPUT_PGM,
				sourceLayerId: LAYER_IDS.SOURCE_VT0,
				lifespan: PieceLifespan.OutOnSegmentChange,
				content: literal<VTContent>({
					fileName: mockFileName0,
					path: mockPath0,
					sourceDuration: 0,
				}),
				expectedPackages: [getExpectedPackage('id0', mockPath0), getExpectedPackage('id1', mockPath0)],
				expectedPlayoutItems: undefined,
			}),
			literal<Piece>({
				...defaultPiece(
					protectString<PieceId>('mockPiece1'),
					protectString<RundownId>(''),
					protectString<SegmentId>(''),
					protectString<PartId>('mockPart0')
				),
				name: '',
				outputLayerId: LAYER_IDS.OUTPUT_PGM,
				sourceLayerId: LAYER_IDS.SOURCE_VT0,
				lifespan: PieceLifespan.OutOnSegmentChange,
				content: literal<VTContent>({
					fileName: mockFileName1,
					path: mockPath1,
					sourceDuration: 0,
				}),
				expectedPackages: [getExpectedPackage('id0', mockPath1)],
				expectedPlayoutItems: undefined,
			}),
		]

		const adLibPieces: ReadonlyDeep<AdLibPiece>[] = [
			literal<AdLibPiece>({
				...defaultAdLibPiece(
					protectString<PieceId>('mockAdLib0'),
					protectString<RundownId>(''),
					protectString<PartId>('mockPart0')
				),
				name: '',
				_rank: 0,
				lifespan: PieceLifespan.WithinPart,
				outputLayerId: LAYER_IDS.OUTPUT_PGM,
				sourceLayerId: LAYER_IDS.SOURCE_VT0,
				content: literal<VTContent>({
					fileName: mockFileName1,
					path: mockPath1,
					sourceDuration: 0,
				}),
				expectedPackages: [getExpectedPackage('id0', mockPath1)],
			}),
		]

		return { part, pieces, adLibPieces }
	}

	test('Generates for a Part', async () => {
		const setExpectedPlayoutItems = vi.fn()

		const { part, pieces, adLibPieces } = getMockPartContent()

		const partModel: IngestPartModel = {
			part,
			pieces,
			adLibActions: [],
			adLibPieces,
			expectedPlayoutItems: [],
			expectedPackages: [],

			setExpectedPlayoutItems,
			setInvalid: function (_invalid: boolean): void {
				throw new Error('Function not implemented.')
			},

			hasChanges: () => false,
		}

		updateExpectedMediaAndPlayoutItemsForPartModel(context, partModel)

		expect(setExpectedPlayoutItems).toHaveBeenCalledTimes(1)
		expect(setExpectedPlayoutItems).toHaveBeenCalledWith([])
	})
})
