import type { AdLibPiece } from '@sofie-automation/corelib/dist/dataModel/AdLibPiece'
import type {
	RundownPlaylistId,
	RundownId,
	BlueprintId,
	ShowStyleBaseId,
	PartId,
	PeripheralDeviceId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import { EmptyPieceTimelineObjectsBlob, type Piece } from '@sofie-automation/corelib/dist/dataModel/Piece'
import type { RundownBaselineAdLibItem } from '@sofie-automation/corelib/dist/dataModel/RundownBaselineAdLibPiece'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { getCurrentTime, getSystemVersion } from '../lib/index.js'
import {
	IBlueprintPieceType,
	type IOutputLayer,
	type ISourceLayer,
	PieceLifespan,
	PlaylistTimingType,
	SourceLayerType,
	StatusCode,
} from '@sofie-automation/blueprints-integration'
import type { ProcessedShowStyleCompound } from '../jobs/index.js'
import type { DBShowStyleBase } from '@sofie-automation/corelib/dist/dataModel/ShowStyleBase'
import type { DBShowStyleVariant } from '@sofie-automation/corelib/dist/dataModel/ShowStyleVariant'
import { getRandomId, literal, normalizeArray } from '@sofie-automation/corelib/dist/lib'
import _ from 'underscore'
import { defaultRundownPlaylist } from './defaultCollectionObjects.js'
import {
	PeripheralDeviceCategory,
	PeripheralDeviceType,
	type PeripheralDevice,
	type PeripheralDeviceSubType,
	PERIPHERAL_SUBTYPE_PROCESS,
} from '@sofie-automation/corelib/dist/dataModel/PeripheralDevice'
import { createShowStyleCompound } from '../showStyles.js'
import type { ReadonlyDeep } from 'type-fest'
import { wrapDefaultObject } from '@sofie-automation/corelib/dist/settings/objectWithOverrides'
import { processShowStyleBase, processShowStyleVariant } from '../jobs/showStyle.js'
import { JSONBlobStringify } from '@sofie-automation/shared-lib/dist/lib/JSONBlob'
import type { MockJobContext } from './context.js'

export enum LAYER_IDS {
	SOURCE_CAM0 = 'cam0',
	SOURCE_VT0 = 'vt0',
	SOURCE_TRANSITION0 = 'transition0',
	SOURCE_GRAPHICS0 = 'graphics0',
	OUTPUT_PGM = 'pgm',
}

export async function setupMockShowStyleCompound(
	context: MockJobContext,
	blueprintId?: BlueprintId,
	doc?: Partial<DBShowStyleBase>,
	doc2?: Partial<DBShowStyleVariant>
): Promise<ReadonlyDeep<ProcessedShowStyleCompound>> {
	const base = await setupMockShowStyleBase(context, blueprintId, doc)
	const variant = await setupMockShowStyleVariant(context, base._id, doc2)
	const compound = createShowStyleCompound(processShowStyleBase(base), processShowStyleVariant(variant))
	// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
	return compound!
}

export async function setupMockShowStyleBase(
	context: MockJobContext,
	blueprintId?: BlueprintId,
	doc?: Partial<DBShowStyleBase>
): Promise<DBShowStyleBase> {
	doc = doc || {}

	const dbI = (await context.mockCollections.ShowStyleBases.findFetch()).length

	const defaultShowStyleBase: DBShowStyleBase = {
		_id: protectString<ShowStyleBaseId>('mockShowStyleBase' + dbI),
		name: 'mockShowStyleBase',
		outputLayersWithOverrides: wrapDefaultObject(
			normalizeArray(
				[
					literal<IOutputLayer>({
						_id: LAYER_IDS.OUTPUT_PGM,
						_rank: 0,
						isPGM: true,
						name: 'PGM',
					}),
				],
				'_id'
			)
		),
		sourceLayersWithOverrides: wrapDefaultObject(
			normalizeArray(
				[
					literal<ISourceLayer>({
						_id: LAYER_IDS.SOURCE_CAM0,
						_rank: 0,
						name: 'Camera',
						type: SourceLayerType.CAMERA,
						exclusiveGroup: 'main',
					}),
					literal<ISourceLayer>({
						_id: LAYER_IDS.SOURCE_VT0,
						_rank: 1,
						name: 'VT',
						type: SourceLayerType.VT,
						exclusiveGroup: 'main',
					}),
					literal<ISourceLayer>({
						_id: LAYER_IDS.SOURCE_TRANSITION0,
						_rank: 2,
						name: 'Transition',
						type: SourceLayerType.TRANSITION,
					}),
					literal<ISourceLayer>({
						_id: LAYER_IDS.SOURCE_GRAPHICS0,
						_rank: 3,
						name: 'Graphic',
						type: SourceLayerType.GRAPHICS,
					}),
				],
				'_id'
			)
		),
		branding: wrapDefaultObject({}),
		blueprintConfigWithOverrides: wrapDefaultObject({}),
		blueprintId: blueprintId ?? protectString('blueprint0'),
		// hotkeyLegend?: Array<HotkeyDefinition>
		_rundownVersionHash: '',
		lastBlueprintConfig: undefined,
		lastBlueprintFixUpHash: undefined,
	}
	const showStyleBase = _.extend(defaultShowStyleBase, doc)
	await context.mockCollections.ShowStyleBases.insertOne(showStyleBase)
	return showStyleBase
}
export async function setupMockShowStyleVariant(
	context: MockJobContext,
	showStyleBaseId: ShowStyleBaseId,
	doc?: Partial<DBShowStyleVariant>
): Promise<DBShowStyleVariant> {
	doc = doc || {}

	const dbI = (await context.mockCollections.ShowStyleVariants.findFetch()).length

	const defaultShowStyleVariant: DBShowStyleVariant = {
		_id: protectString('mockShowStyleVariant' + dbI),
		name: 'mockShowStyleVariant',
		showStyleBaseId: showStyleBaseId,
		blueprintConfigWithOverrides: wrapDefaultObject({}),
		_rundownVersionHash: '',
		_rank: 0,
	}
	const showStyleVariant = _.extend(defaultShowStyleVariant, doc)
	await context.mockCollections.ShowStyleVariants.insertOne(showStyleVariant)

	return showStyleVariant
}

export async function setupDefaultRundownPlaylist(
	context: MockJobContext,
	showStyleCompound0?: ReadonlyDeep<ProcessedShowStyleCompound>,
	rundownId0?: RundownId
): Promise<{ rundownId: RundownId; playlistId: RundownPlaylistId }> {
	const rundownId: RundownId = rundownId0 ?? getRandomId()

	const showStyleCompound =
		showStyleCompound0 ||
		(await context.mockCollections.ShowStyleVariants.findOne().then(
			async (v) => v && context.getShowStyleCompound(v._id)
		))
	if (!showStyleCompound) throw new Error('No ShowStyle compound exists in the database yet')

	const playlistId = await context.mockCollections.RundownPlaylists.insertOne(
		defaultRundownPlaylist(protectString<RundownPlaylistId>('playlist_' + rundownId), context.studioId)
	)
	await setupDefaultRundown(context, showStyleCompound, playlistId, rundownId)

	return {
		rundownId,
		playlistId,
	}
}

export async function setupDefaultRundown(
	context: MockJobContext,
	showStyleCompound: ReadonlyDeep<ProcessedShowStyleCompound>,
	playlistId: RundownPlaylistId,
	rundownId: RundownId
): Promise<void> {
	const outputLayerIds = Object.keys(showStyleCompound.outputLayers)
	const sourceLayerIds = Object.keys(showStyleCompound.sourceLayers)

	await context.mockCollections.Rundowns.insertOne({
		studioId: context.studioId,
		showStyleBaseId: showStyleCompound._id,
		showStyleVariantId: showStyleCompound.showStyleVariantId,

		playlistId: playlistId,

		_id: rundownId,
		externalId: 'MOCK_RUNDOWN',
		name: 'Default Rundown',

		created: getCurrentTime(),
		modified: getCurrentTime(),
		importVersions: {
			studio: '',
			showStyleBase: '',
			showStyleVariant: '',
			blueprint: '',
			core: '',
		},

		timing: {
			type: PlaylistTimingType.None,
		},

		source: {
			type: 'http',
		},
	})

	const segment0Id = await context.mockCollections.Segments.insertOne({
		_id: protectString(rundownId + '_segment0'),
		_rank: 0,
		externalId: 'MOCK_SEGMENT_0',
		rundownId: rundownId,
		name: 'Segment 0',
	})

	const part00: DBPart = {
		_id: protectString<PartId>(rundownId + '_part0_0'),
		segmentId: segment0Id,
		rundownId: rundownId,
		_rank: 0,
		externalId: 'MOCK_PART_0_0',
		title: 'Part 0 0',
		expectedDurationWithTransition: undefined,
	}
	await context.mockCollections.Parts.insertOne(part00)

	const piece000: Piece = {
		_id: protectString(rundownId + '_piece000'),
		externalId: 'MOCK_PIECE_000',
		startRundownId: rundownId,
		startSegmentId: part00.segmentId,
		startPartId: part00._id,
		name: 'Piece 000',
		enable: {
			start: 0,
		},
		sourceLayerId: sourceLayerIds[0],
		outputLayerId: outputLayerIds[0],
		pieceType: IBlueprintPieceType.Normal,
		lifespan: PieceLifespan.WithinPart,
		invalid: false,
		content: {},
		timelineObjectsString: EmptyPieceTimelineObjectsBlob,
	}
	await context.mockCollections.Pieces.insertOne(piece000)

	const piece001: Piece = {
		_id: protectString(rundownId + '_piece001'),
		externalId: 'MOCK_PIECE_001',
		startRundownId: rundownId,
		startSegmentId: part00.segmentId,
		startPartId: part00._id,
		name: 'Piece 001',
		enable: {
			start: 0,
		},
		sourceLayerId: sourceLayerIds[1],
		outputLayerId: outputLayerIds[0],
		pieceType: IBlueprintPieceType.Normal,
		lifespan: PieceLifespan.WithinPart,
		invalid: false,
		content: {},
		timelineObjectsString: EmptyPieceTimelineObjectsBlob,
	}
	await context.mockCollections.Pieces.insertOne(piece001)

	const adLibPiece000: AdLibPiece = {
		_id: protectString(rundownId + '_adLib000'),
		_rank: 0,
		expectedDuration: 1000,
		lifespan: PieceLifespan.WithinPart,
		externalId: 'MOCK_ADLIB_000',
		partId: part00._id,
		rundownId: rundownId,
		name: 'AdLib 0',
		sourceLayerId: sourceLayerIds[1],
		outputLayerId: outputLayerIds[0],
		content: {},
		timelineObjectsString: EmptyPieceTimelineObjectsBlob,
	}

	await context.mockCollections.AdLibPieces.insertOne(adLibPiece000)

	const part01: DBPart = {
		_id: protectString<PartId>(rundownId + '_part0_1'),
		segmentId: segment0Id,
		rundownId: rundownId,
		_rank: 1,
		externalId: 'MOCK_PART_0_1',
		title: 'Part 0 1',
		expectedDurationWithTransition: undefined,
	}
	await context.mockCollections.Parts.insertOne(part01)

	const piece010: Piece = {
		_id: protectString(rundownId + '_piece010'),
		externalId: 'MOCK_PIECE_010',
		startRundownId: rundownId,
		startSegmentId: part01.segmentId,
		startPartId: part01._id,
		name: 'Piece 010',
		enable: {
			start: 0,
		},
		sourceLayerId: sourceLayerIds[0],
		outputLayerId: outputLayerIds[0],
		pieceType: IBlueprintPieceType.Normal,
		lifespan: PieceLifespan.WithinPart,
		invalid: false,
		content: {},
		timelineObjectsString: EmptyPieceTimelineObjectsBlob,
	}
	await context.mockCollections.Pieces.insertOne(piece010)

	const segment1Id = await context.mockCollections.Segments.insertOne({
		_id: protectString(rundownId + '_segment1'),
		_rank: 1,
		externalId: 'MOCK_SEGMENT_2',
		rundownId: rundownId,
		name: 'Segment 1',
	})

	const part10: DBPart = {
		_id: protectString<PartId>(rundownId + '_part1_0'),
		segmentId: segment1Id,
		rundownId: rundownId,
		_rank: 0,
		externalId: 'MOCK_PART_1_0',
		title: 'Part 1 0',
		expectedDurationWithTransition: undefined,
	}
	await context.mockCollections.Parts.insertOne(part10)

	const part11: DBPart = {
		_id: protectString<PartId>(rundownId + '_part1_1'),
		segmentId: segment1Id,
		rundownId: rundownId,
		_rank: 1,
		externalId: 'MOCK_PART_1_1',
		title: 'Part 1 1',
		expectedDurationWithTransition: undefined,
	}
	await context.mockCollections.Parts.insertOne(part11)

	const part12: DBPart = {
		_id: protectString<PartId>(rundownId + '_part1_2'),
		segmentId: segment1Id,
		rundownId: rundownId,
		_rank: 2,
		externalId: 'MOCK_PART_1_2',
		title: 'Part 1 2',
		expectedDurationWithTransition: undefined,
	}
	await context.mockCollections.Parts.insertOne(part12)

	await context.mockCollections.Segments.insertOne({
		_id: protectString(rundownId + '_segment2'),
		_rank: 2,
		externalId: 'MOCK_SEGMENT_2',
		rundownId: rundownId,
		name: 'Segment 2',
	})

	const globalAdLib0: RundownBaselineAdLibItem = {
		_id: protectString(rundownId + '_globalAdLib0'),
		_rank: 0,
		externalId: 'MOCK_GLOBAL_ADLIB_0',
		lifespan: PieceLifespan.OutOnRundownEnd,
		rundownId: rundownId,
		name: 'Global AdLib 0',
		sourceLayerId: sourceLayerIds[0],
		outputLayerId: outputLayerIds[0],
		content: {},
		timelineObjectsString: EmptyPieceTimelineObjectsBlob,
	}

	const globalAdLib1: RundownBaselineAdLibItem = {
		_id: protectString(rundownId + '_globalAdLib1'),
		_rank: 0,
		externalId: 'MOCK_GLOBAL_ADLIB_1',
		lifespan: PieceLifespan.OutOnRundownEnd,
		rundownId: rundownId,
		name: 'Global AdLib 1',
		sourceLayerId: sourceLayerIds[1],
		outputLayerId: outputLayerIds[0],
		content: {},
		timelineObjectsString: EmptyPieceTimelineObjectsBlob,
	}

	await context.mockCollections.RundownBaselineAdLibPieces.insertOne(globalAdLib0)
	await context.mockCollections.RundownBaselineAdLibPieces.insertOne(globalAdLib1)
}

export async function setupMockPeripheralDevice(
	context: MockJobContext,
	category: PeripheralDeviceCategory,
	type: PeripheralDeviceType,
	subType: PeripheralDeviceSubType,
	doc?: Partial<PeripheralDevice>
): Promise<PeripheralDevice> {
	doc = doc || {}

	const dbI = (await context.mockCollections.PeripheralDevices.findFetch()).length

	const defaultDevice: PeripheralDevice = {
		_id: protectString<PeripheralDeviceId>('mockDevice' + dbI),
		name: 'mockDevice',
		deviceName: 'Mock Gateway',
		studioAndConfigId: {
			studioId: context.studioId,
			configId: 'test',
		},
		nrcsName: category === PeripheralDeviceCategory.INGEST ? 'MOCK-NRCS' : undefined,

		category: category,
		type: type,
		subType: subType,

		created: 1234,
		status: {
			statusCode: StatusCode.GOOD,
			statusDetails: [],
		},
		lastSeen: 1234,
		lastConnected: 1234,
		connected: true,
		connectionId: 'myConnectionId',
		token: 'mockToken',
		configManifest: {
			deviceConfigSchema: JSONBlobStringify({}),
			subdeviceManifest: {},
		},
		versions: {
			'@sofie-automation/server-core-integration': getSystemVersion(),
		},
	}
	const device = _.extend(defaultDevice, doc) as PeripheralDevice
	await context.mockCollections.PeripheralDevices.insertOne(device)
	return device
}

export async function setupMockIngestDevice(context: MockJobContext): Promise<PeripheralDevice> {
	return setupMockPeripheralDevice(
		context,
		PeripheralDeviceCategory.INGEST,
		PeripheralDeviceType.MOS,
		PERIPHERAL_SUBTYPE_PROCESS
	)
}
