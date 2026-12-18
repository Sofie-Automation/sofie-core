import type { DBPart } from './dataModel/Part.js'
import type { CollectionName, CustomCollectionName } from './dataModel/Collections.js'
import type { MongoQuery } from './mongo.js'
import type { AdLibAction } from './dataModel/AdlibAction.js'
import type { AdLibPiece } from './dataModel/AdLibPiece.js'
import type { RundownBaselineAdLibAction } from './dataModel/RundownBaselineAdLibAction.js'
import type { RundownBaselineAdLibItem } from './dataModel/RundownBaselineAdLibPiece.js'
import type { DBPartInstance, PartInstance } from './dataModel/PartInstance.js'
import type { DBRundown } from './dataModel/Rundown.js'
import type { DBRundownPlaylist } from './dataModel/RundownPlaylist/RundownPlaylist.js'
import type { DBSegment } from './dataModel/Segment.js'
import type { DBShowStyleBase } from './dataModel/ShowStyleBase.js'
import type { DBShowStyleVariant } from './dataModel/ShowStyleVariant.js'
import type { DBStudio } from './dataModel/Studio.js'
import type { NrcsIngestDataCacheObj } from './dataModel/NrcsIngestDataCache.js'
import type { DBTimelineDatastoreEntry } from '@sofie-automation/shared-lib/dist/core/model/TimelineDatastore'
import type { Blueprint } from './dataModel/Blueprint.js'
import type { BucketAdLibAction } from './dataModel/BucketAdLibAction.js'
import type { BucketAdLib } from './dataModel/BucketAdLibPiece.js'
import type { ExpectedPackageWorkStatus } from './dataModel/ExpectedPackageWorkStatuses.js'
import type { ExpectedPackageDB } from './dataModel/ExpectedPackages.js'
import type { ExternalMessageQueueObj } from './dataModel/ExternalMessageQueue.js'
import type { PackageContainerStatusDB } from './dataModel/PackageContainerStatus.js'
import type { PeripheralDevice } from './dataModel/PeripheralDevice.js'
import type { Piece } from './dataModel/Piece.js'
import type { PieceInstance } from './dataModel/PieceInstance.js'
import type { TimelineComplete } from './dataModel/Timeline.js'
import type {
	PartId,
	PartInstanceId,
	PeripheralDeviceId,
	RundownId,
	RundownPlaylistId,
	ShowStyleBaseId,
	StudioId,
} from '@sofie-automation/shared-lib/dist/core/model/Ids'
import type {
	BlueprintId,
	BucketId,
	RundownPlaylistActivationId,
	SegmentId,
	ShowStyleVariantId,
} from './dataModel/Ids.js'
import type { PackageInfoDB } from './dataModel/PackageInfos.js'
import type { UIPieceContentStatus } from './dataModel/PieceContentStatus.js'
import type { TimingStateDoc } from './dataModel/TimingState.js'
import type { UISegmentNote } from './dataModel/Notes.js'
import type { Bucket } from './dataModel/Bucket.js'
import type { DBNotificationObj } from './dataModel/Notifications.js'

/**
 * Ids of possible DDP subscriptions for any the UI and gateways accessing the Rundown & RundownPlaylist model.
 */
export enum CorelibPubSub {
	/**
	 * Fetch RundownPlaylists. Either all in the system, limited to certain Studios, or to specific RundownPlaylists by id.
	 */
	rundownPlaylists = 'rundownPlaylists',
	/**
	 * Fetch Rundowns belonging to specific RundownPlaylists by id.
	 */
	rundownsInPlaylists = 'rundownsInPlaylists',
	/**
	 * Fetch Rundowns belonging to certain ShowStyleBases.
	 */
	rundownsWithShowStyleBases = 'rundownsWithShowStyleBases',
	/**
	 * Fetch cached ingest data
	 */
	ingestDataCache = 'ingestDataCache',

	/**
	 * Fetch baseline adlib pieces belonging to the specified Rundowns
	 */
	uiRundownBaselineAdLibPieces = 'uiRundownBaselineAdLibPieces',
	/**
	 * Fetch baseline adlib actions belonging to the specified Rundowns
	 */
	uiRundownBaselineAdLibActions = 'uiRundownBaselineAdLibActions',
	/**
	 * Fetch adlib actions belonging to the specified Rundowns
	 */
	uiAdLibActions = 'uiAdLibActions',
	/**
	 * Fetch adlib actions belonging to the specified Part, limited to the specified sourceLayerIds
	 * These are published into the same collection as {@link CorelibPubSub.uiAdLibActions}.
	 */
	uiAdLibActionsForPart = 'uiAdLibActionsForPart',
	/**
	 * Fetch adlib pieces belonging to the specified Rundowns
	 */
	uiAdLibPieces = 'uiAdLibPieces',
	/**
	 * Fetch adlib pieces belonging to the specified Part, limited to the specified sourceLayerIds
	 * These are published into the same collection as {@link CorelibPubSub.uiAdLibPieces}.
	 */
	uiAdLibPiecesForPart = 'uiAdLibPiecesForPart',

	/**
	 *  Fetch Segments belonging to the specified Rundowns, optionally omitting ones set as hidden
	 */
	segments = 'segments',
	/**
	 * Fetch Pieces belonging to the specified Rundowns, optionally limiting the result to the specified Parts
	 */
	uiPieces = 'uiPieces',
	/**
	 * Fetch Pieces which are infinite and start within the specified range of Segments or Rundowns.
	 * These are published into the same collection as {@link CorelibPubSub.uiPieces}.
	 */
	uiPiecesInfiniteStartingBefore = 'uiPiecesInfiniteStartingBefore',
	/**
	 * Fetch PieceInstances in the specified Rundowns, optionally limiting the result to the specified PartInstances
	 * and/or RundownPlaylistActivationId.
	 * Optionally only returning PieceInstances which are playing and were sourced from adlibs, or have tags set.
	 * Optionally omitting any timing information, to reduce data churn.
	 * Any reset PieceInstances will be omitted
	 */
	uiPieceInstances = 'uiPieceInstances',

	/**
	 * Fetch all Timeline Datastore entries in the specified Studio
	 */
	timelineDatastore = 'timelineDatastore',

	/**
	 * Fetch all Expected Packages in the specified Studios
	 */
	expectedPackages = 'expectedPackages',
	/**
	 * Fetch all Expected Package statuses in the specified Studios
	 */
	expectedPackageWorkStatuses = 'expectedPackageWorkStatuses',
	/**
	 * Fetch notifications for playlist
	 */
	notificationsForRundownPlaylist = 'notificationsForRundownPlaylist',
	/**
	 * Fetch notifications for rundown
	 */
	notificationsForRundown = 'notificationsForRundown',
	/**
	 * Fetch all Package container statuses in the specified Studios
	 */
	packageContainerStatuses = 'packageContainerStatuses',

	/**
	 * Fetch either all buckets for the given Studio, or the Bucket specified.
	 */
	buckets = 'buckets',
	/**
	 * Fetch all bucket adlib pieces for the specified Studio and Bucket (or all buckets in a Studio).
	 * The result will be limited to ones valid to the ShowStyleVariants specified, as well as ones marked as valid in any ShowStyleVariant
	 */
	bucketAdLibPieces = 'bucketAdLibPieces',
	/**
	 * Fetch all bucket adlib action for the specified Studio and Bucket (or all buckets in a Studio).
	 * The result will be limited to ones valid to the ShowStyleVariants specified, as well as ones marked as valid in any ShowStyleVariant
	 */
	bucketAdLibActions = 'bucketAdLibActions',

	/**
	 * Fetch all the External Message Queue documents with a raw mongo query
	 */
	externalMessageQueue = 'externalMessageQueue',

	/**
	 * Fetch either all Blueprints, or the ones specified
	 */
	blueprints = 'blueprints',
	/**
	 * Fetch either all ShowStyleBases, or the ones specified
	 */
	showStyleBases = 'showStyleBases',
	/**
	 * Fetch either all ShowStyleVariants, or the ones specified
	 */
	showStyleVariants = 'showStyleVariants',
	/**
	 * Fetch either all Studios, or the ones specified
	 */
	studios = 'studios',

	/**
	 * Fetch either all PeripheralDevices, or the ones specified
	 */
	peripheralDevices = 'peripheralDevices',
	/**
	 * Fetch all the PeripheralDevices and sub-devices for the specified Studio
	 */
	peripheralDevicesAndSubDevices = 'peripheralDevicesAndSubDevices',

	/**
	 * Fetch all the PackageInfos owned by a PeripheralDevice
	 */
	packageInfos = 'packageInfos',

	/**
	 * Fetch the Pieces content-status in the given RundownPlaylist
	 * If the id is null, nothing will be returned
	 */
	uiPieceContentStatuses = 'uiPieceContentStatuses',
	/**
	 * Fetch all Parts in the given RundownPlaylist, with the calculated overrides applied (such as those from the QuickLoop).
	 * If the id is null, nothing will be returned.
	 */
	uiParts = 'uiParts',
	/**
	 * Fetch all PartInstances for the given RundownPlaylist activation, with the calculated overrides applied
	 * (such as those from the QuickLoop). Any reset PartInstances will be omitted.
	 * If the id is null, nothing will be returned.
	 */
	uiPartInstances = 'uiPartInstances',

	/**
	 * Fetch the timing state of everything within the given RundownPlaylist: server-computed timing
	 * values expressed as TimerStates (unix-timestamp based), which consumers evaluate locally
	 * against the clock. Documents are a discriminated union keyed on `type`, with one document per
	 * "area": the playlist, each segment and each part. Part documents are keyed by PartId.
	 * If the id is null, nothing will be returned
	 */
	playlistTimingState = 'playlistTimingState',
	/**
	 * Fetch the resolved notes for the Segments and Parts in the given RundownPlaylist, from ingest and playout
	 * If the id is null, nothing will be returned.
	 */
	uiSegmentNotes = 'uiSegmentNotes',
}

/**
 * Type definitions for DDP subscriptions for any the UI and gateways accessing the Rundown & RundownPlaylist model.
 */
export interface CorelibPubSubTypes {
	[CorelibPubSub.blueprints]: (
		/** BlueprintIds to fetch for, or null to fetch all */
		blueprintIds: BlueprintId[] | null,
		token?: string
	) => CollectionName.Blueprints

	[CorelibPubSub.externalMessageQueue]: (
		selector: MongoQuery<ExternalMessageQueueObj>,
		token?: string
	) => CollectionName.ExternalMessageQueue
	[CorelibPubSub.peripheralDevices]: (
		/** PeripheralDeviceId to fetch for, or null to fetch all */
		deviceIds: PeripheralDeviceId[] | null,
		token?: string
	) => CollectionName.PeripheralDevices
	[CorelibPubSub.peripheralDevicesAndSubDevices]: (studioId: StudioId) => CollectionName.PeripheralDevices
	[CorelibPubSub.uiRundownBaselineAdLibPieces]: (
		rundownIds: RundownId[]
	) => CustomCollectionName.UIRundownBaselineAdLibPieces
	[CorelibPubSub.uiRundownBaselineAdLibActions]: (
		rundownIds: RundownId[]
	) => CustomCollectionName.UIRundownBaselineAdLibActions
	[CorelibPubSub.ingestDataCache]: (
		selector: MongoQuery<NrcsIngestDataCacheObj>,
		token?: string
	) => CollectionName.NrcsIngestDataCache
	[CorelibPubSub.rundownPlaylists]: (
		/** RundownPlaylistIds to fetch for, or null to fetch all */
		rundownPlaylistIds: RundownPlaylistId[] | null,
		/** StudioIds to fetch for, or null to fetch all */
		studioIds: StudioId[] | null,
		token?: string
	) => CollectionName.RundownPlaylists
	[CorelibPubSub.rundownsInPlaylists]: (playlistIds: RundownPlaylistId[], token?: string) => CollectionName.Rundowns
	[CorelibPubSub.rundownsWithShowStyleBases]: (
		showStyleBaseIds: ShowStyleBaseId[],
		token?: string
	) => CollectionName.Rundowns
	[CorelibPubSub.uiAdLibActions]: (rundownIds: RundownId[]) => CustomCollectionName.UIAdLibActions
	[CorelibPubSub.uiAdLibActionsForPart]: (
		partId: PartId,
		sourceLayerIds: string[]
	) => CustomCollectionName.UIAdLibActions
	[CorelibPubSub.uiAdLibPieces]: (rundownIds: RundownId[]) => CustomCollectionName.UIAdLibPieces
	[CorelibPubSub.uiAdLibPiecesForPart]: (
		partId: PartId,
		sourceLayerIds: string[]
	) => CustomCollectionName.UIAdLibPieces
	[CorelibPubSub.uiPieces]: (
		rundownIds: RundownId[],
		/** PartIds to fetch for, or null to fetch all */
		partIds: PartId[] | null
	) => CustomCollectionName.UIPieces
	[CorelibPubSub.uiPiecesInfiniteStartingBefore]: (
		thisRundownId: RundownId,
		segmentsIdsBefore: SegmentId[],
		rundownIdsBefore: RundownId[]
	) => CustomCollectionName.UIPieces
	[CorelibPubSub.uiPieceInstances]: (
		rundownIds: RundownId[],
		/** PartInstanceIds to fetch for, or null to fetch all */
		partInstanceIds: PartInstanceId[] | null,
		/** RundownPlaylistActivationId to limit the result to, or null for any */
		playlistActivationId: RundownPlaylistActivationId | null,
		filter: {
			/** Only include PieceInstances which are playing as an adlib, or with tags */
			onlyPlayingAdlibsOrWithTags?: boolean
			/** Omit any timing information from the PieceInstances, to reduce data churn */
			omitTimings?: boolean
		}
	) => CustomCollectionName.UIPieceInstances
	[CorelibPubSub.segments]: (
		rundownIds: RundownId[],
		filter: {
			/** Omit any Segments marked with `isHidden` */
			omitHidden?: boolean
		},
		token?: string
	) => CollectionName.Segments
	[CorelibPubSub.showStyleBases]: (
		/** ShowStyleBaseIds to fetch for, or null to fetch all */
		showStyleBaseIds: ShowStyleBaseId[] | null,
		token?: string
	) => CollectionName.ShowStyleBases
	[CorelibPubSub.showStyleVariants]: (
		/** ShowStyleBaseIds to fetch for, or null to fetch all */
		showStyleBaseIds: ShowStyleBaseId[] | null,
		/** ShowStyleVariantId to fetch for, or null to fetch all */
		showStyleVariantIds: ShowStyleVariantId[] | null,
		token?: string
	) => CollectionName.ShowStyleVariants
	[CorelibPubSub.studios]: (
		/** StudioIds to fetch for, or null to fetch all */
		studioIds: StudioId[] | null,
		token?: string
	) => CollectionName.Studios
	[CorelibPubSub.timelineDatastore]: () => CollectionName.TimelineDatastore
	[CorelibPubSub.buckets]: (studioId: StudioId, bucketId: BucketId | null, token?: string) => CollectionName.Buckets
	[CorelibPubSub.bucketAdLibPieces]: (
		studioId: StudioId,
		bucketId: BucketId | null,
		showStyleVariantIds: ShowStyleVariantId[]
	) => CollectionName.BucketAdLibPieces
	[CorelibPubSub.bucketAdLibActions]: (
		studioId: StudioId,
		bucketId: BucketId | null,
		showStyleVariantIds: ShowStyleVariantId[]
	) => CollectionName.BucketAdLibActions
	[CorelibPubSub.expectedPackages]: (studioIds: StudioId[], token?: string) => CollectionName.ExpectedPackages
	[CorelibPubSub.expectedPackageWorkStatuses]: (
		studioIds: StudioId[],
		token?: string
	) => CollectionName.ExpectedPackageWorkStatuses
	[CorelibPubSub.packageContainerStatuses]: (
		studioIds: StudioId[],
		token?: string
	) => CollectionName.PackageContainerStatuses
	[CorelibPubSub.notificationsForRundown]: (studioId: StudioId, rundownId: RundownId) => CollectionName.Notifications
	[CorelibPubSub.notificationsForRundownPlaylist]: (
		studioId: StudioId,
		playlistId: RundownPlaylistId
	) => CollectionName.Notifications
	[CorelibPubSub.packageInfos]: (deviceId: PeripheralDeviceId, token?: string) => CollectionName.PackageInfos

	[CorelibPubSub.uiPieceContentStatuses]: (
		rundownPlaylistId: RundownPlaylistId | null
	) => CustomCollectionName.UIPieceContentStatuses
	[CorelibPubSub.uiParts]: (playlistId: RundownPlaylistId | null) => CustomCollectionName.UIParts
	[CorelibPubSub.uiPartInstances]: (
		playlistActivationId: RundownPlaylistActivationId | null
	) => CustomCollectionName.UIPartInstances

	[CorelibPubSub.playlistTimingState]: (
		rundownPlaylistId: RundownPlaylistId | null
	) => CustomCollectionName.PlaylistTimingState
	[CorelibPubSub.uiSegmentNotes]: (playlistId: RundownPlaylistId | null) => CustomCollectionName.UISegmentNotes
}

export type CorelibPubSubCollections = {
	[CollectionName.AdLibActions]: AdLibAction
	[CollectionName.AdLibPieces]: AdLibPiece
	[CollectionName.Blueprints]: Blueprint
	[CollectionName.Buckets]: Bucket
	[CollectionName.BucketAdLibActions]: BucketAdLibAction
	[CollectionName.BucketAdLibPieces]: BucketAdLib
	[CollectionName.ExpectedPackages]: ExpectedPackageDB
	[CollectionName.ExpectedPackageWorkStatuses]: ExpectedPackageWorkStatus
	[CollectionName.ExternalMessageQueue]: ExternalMessageQueueObj
	[CollectionName.Notifications]: DBNotificationObj
	[CollectionName.NrcsIngestDataCache]: NrcsIngestDataCacheObj
	[CollectionName.PartInstances]: DBPartInstance
	[CollectionName.PackageContainerStatuses]: PackageContainerStatusDB
	[CollectionName.PackageInfos]: PackageInfoDB
	[CollectionName.Parts]: DBPart
	[CollectionName.PeripheralDevices]: PeripheralDevice
	[CollectionName.PieceInstances]: PieceInstance
	[CollectionName.Pieces]: Piece
	[CollectionName.RundownBaselineAdLibActions]: RundownBaselineAdLibAction
	[CollectionName.RundownBaselineAdLibPieces]: RundownBaselineAdLibItem
	[CollectionName.RundownPlaylists]: DBRundownPlaylist
	[CollectionName.Rundowns]: DBRundown
	[CollectionName.Segments]: DBSegment
	[CollectionName.ShowStyleBases]: DBShowStyleBase
	[CollectionName.ShowStyleVariants]: DBShowStyleVariant
	[CollectionName.Studios]: DBStudio
	[CollectionName.Timelines]: TimelineComplete
	[CollectionName.TimelineDatastore]: DBTimelineDatastoreEntry
} & CorelibPubSubCustomCollections

export type CorelibPubSubCustomCollections = {
	[CustomCollectionName.UIPieceContentStatuses]: UIPieceContentStatus
	[CustomCollectionName.UIParts]: DBPart
	[CustomCollectionName.UIPartInstances]: PartInstance
	[CustomCollectionName.UIPieceInstances]: PieceInstance
	[CustomCollectionName.UIPieces]: Piece
	[CustomCollectionName.UIAdLibPieces]: AdLibPiece
	[CustomCollectionName.UIAdLibActions]: AdLibAction
	[CustomCollectionName.UIRundownBaselineAdLibActions]: RundownBaselineAdLibAction
	[CustomCollectionName.UIRundownBaselineAdLibPieces]: RundownBaselineAdLibItem
	[CustomCollectionName.PlaylistTimingState]: TimingStateDoc
	[CustomCollectionName.UISegmentNotes]: UISegmentNote
}
