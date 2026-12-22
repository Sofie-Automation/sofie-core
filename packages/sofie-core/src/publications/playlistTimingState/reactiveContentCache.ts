import type { DBSegment } from '@sofie-automation/corelib/dist/dataModel/Segment'
import { InMemoryMongoCollection } from '@sofie-automation/corelib/dist/memoryCollection/index'
import { literal } from '@sofie-automation/corelib/dist/lib'
import type { MongoFieldSpecifierOnesStrict } from '@sofie-automation/corelib/dist/mongo'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import type { DBStudio, IStudioSettings } from '@sofie-automation/corelib/dist/dataModel/Studio'
import type { ShowStyleBaseId, StudioId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { DBRundown } from '@sofie-automation/corelib/dist/dataModel/Rundown'
import type { PieceInstance } from '@sofie-automation/corelib/dist/dataModel/PieceInstance'
import type { SourceLayers } from '@sofie-automation/corelib/dist/dataModel/ShowStyleBase'
import type { UIPart } from '../partsUI/publication.js'
import type { UIPartInstance } from '../partInstancesUI/publication.js'

export type RundownPlaylistFields =
	| '_id'
	| 'studioId'
	| 'activationId'
	| 'timing'
	| 'startedPlayback'
	| 'currentPartInfo'
	| 'nextPartInfo'
	| 'outOfOrderTiming'
	| 'segmentsStartedPlayback'
	| 'quickLoop'
	| 'rundownIdsInOrder'
export const rundownPlaylistFieldSpecifier = literal<
	MongoFieldSpecifierOnesStrict<Pick<DBRundownPlaylist, RundownPlaylistFields>>
>({
	_id: 1,
	studioId: 1,
	activationId: 1,
	timing: 1,
	startedPlayback: 1,
	currentPartInfo: 1,
	nextPartInfo: 1,
	outOfOrderTiming: 1,
	segmentsStartedPlayback: 1,
	quickLoop: 1,
	rundownIdsInOrder: 1,
})

export type SegmentFields = '_id' | '_rank' | 'rundownId' | 'segmentTiming'
export const segmentFieldSpecifier = literal<MongoFieldSpecifierOnesStrict<Pick<DBSegment, SegmentFields>>>({
	_id: 1,
	_rank: 1,
	rundownId: 1,
	segmentTiming: 1,
})

export type StudioFields = '_id' | 'settingsWithOverrides'
export const studioFieldSpecifier = literal<MongoFieldSpecifierOnesStrict<Pick<DBStudio, StudioFields>>>({
	_id: 1,
	settingsWithOverrides: 1,
})

export type RundownFields = '_id' | 'showStyleBaseId'
export const rundownFieldSpecifier = literal<MongoFieldSpecifierOnesStrict<Pick<DBRundown, RundownFields>>>({
	_id: 1,
	showStyleBaseId: 1,
})

/** The source layers of a ShowStyleBase, with its overrides applied */
export interface SourceLayersDoc {
	_id: ShowStyleBaseId
	sourceLayers: SourceLayers
}

/**
 * The fields of the on-air PartInstance's PieceInstances that its freeze-frame is calculated from: which one the
 * presenter's screens show, and the clip that it plays
 */
export const freezeFramePieceInstanceFieldSpecifier = {
	_id: 1,
	partInstanceId: 1,
	'piece.sourceLayerId': 1,
	'piece.enable': 1,
	'piece.content.sourceDuration': 1,
	'piece.content.seek': 1,
	'piece.content.postrollDuration': 1,
	'piece.content.loop': 1,
} as const

export interface StudioSettingsDoc {
	_id: StudioId
	settings: IStudioSettings
}

export interface ContentCache {
	StudioSettings: InMemoryMongoCollection<StudioSettingsDoc>
	RundownPlaylists: InMemoryMongoCollection<Pick<DBRundownPlaylist, RundownPlaylistFields>>
	Segments: InMemoryMongoCollection<Pick<DBSegment, SegmentFields>>
	/** As published by `uiParts`, not the Parts collection - see RundownContentObserver */
	Parts: InMemoryMongoCollection<UIPart>
	/** As published by `uiPartInstances`, not the PartInstances collection - see RundownContentObserver */
	PartInstances: InMemoryMongoCollection<UIPartInstance>
	Rundowns: InMemoryMongoCollection<Pick<DBRundown, RundownFields>>
	ShowStyleSourceLayers: InMemoryMongoCollection<SourceLayersDoc>
	/** Those of the on-air PartInstance only, with only `freezeFramePieceInstanceFieldSpecifier` */
	PieceInstances: InMemoryMongoCollection<PieceInstance>
}

export function createReactiveContentCache(): ContentCache {
	const cache: ContentCache = {
		StudioSettings: new InMemoryMongoCollection<StudioSettingsDoc>('studioSettings'),
		RundownPlaylists: new InMemoryMongoCollection<Pick<DBRundownPlaylist, RundownPlaylistFields>>(
			'rundownPlaylists'
		),
		Segments: new InMemoryMongoCollection<Pick<DBSegment, SegmentFields>>('segments'),
		Parts: new InMemoryMongoCollection<UIPart>('parts'),
		PartInstances: new InMemoryMongoCollection<UIPartInstance>('partInstances'),
		Rundowns: new InMemoryMongoCollection<Pick<DBRundown, RundownFields>>('rundowns'),
		ShowStyleSourceLayers: new InMemoryMongoCollection<SourceLayersDoc>('sourceLayers'),
		PieceInstances: new InMemoryMongoCollection<PieceInstance>('pieceInstances'),
	}

	return cache
}
