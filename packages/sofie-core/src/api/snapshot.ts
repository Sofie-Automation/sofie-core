import { z } from 'zod'
import * as Path from 'path'
import _ from 'underscore'
import type Koa from 'koa'
import KoaRouter from '@koa/router'
import bodyParser from 'koa-bodyparser'
import { check } from '../lib/check.js'
import type { DBStudio } from '@sofie-automation/corelib/dist/dataModel/Studio'
import {
	SnapshotType,
	type SnapshotSystem,
	type SnapshotDebug,
	type SnapshotBase,
	type SnapshotRundownPlaylist,
} from '@sofie-automation/meteor-lib/dist/collections/Snapshots'
import type { UserActionsLogItem } from '@sofie-automation/meteor-lib/dist/collections/UserActionsLog'
import type { PieceGeneric } from '@sofie-automation/corelib/dist/dataModel/Piece'
import type { MediaObject } from '@sofie-automation/shared-lib/dist/core/model/MediaObjects'
import { getRandomId, omit } from '@sofie-automation/corelib/dist/lib'
import type { Time } from '@sofie-automation/shared-lib/dist/lib/lib'
import { protectString, unprotectString, unprotectStringArray } from '@sofie-automation/corelib/dist/protectedString'
import { formatDateTime } from '@sofie-automation/meteor-lib/dist/time'
import { getCurrentTime, fixValidPath } from '../lib/lib.js'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import type { DBShowStyleBase } from '@sofie-automation/corelib/dist/dataModel/ShowStyleBase'
import {
	type PeripheralDevice,
	PERIPHERAL_SUBTYPE_PROCESS,
} from '@sofie-automation/corelib/dist/dataModel/PeripheralDevice'
import { logger } from '../logging.js'
import type { TimelineComplete } from '@sofie-automation/corelib/dist/dataModel/Timeline'
import type { PeripheralDeviceCommand } from '@sofie-automation/corelib/dist/dataModel/PeripheralDeviceCommand'
import type {
	NewSnapshotAPI,
	PlaylistSnapshotOptions,
	SystemSnapshotOptions,
} from '@sofie-automation/meteor-lib/dist/api/shapshot'
import type { ICoreSystem } from '@sofie-automation/meteor-lib/dist/collections/CoreSystem'
import { parseVersion } from '../systemStatus/semverUtils.js'
import { CURRENT_SYSTEM_VERSION } from '../migration/currentSystemVersion.js'
import { isVersionSupported } from '../migration/databaseMigration.js'
import type { DBShowStyleVariant } from '@sofie-automation/corelib/dist/dataModel/ShowStyleVariant'
import type { Blueprint } from '@sofie-automation/corelib/dist/dataModel/Blueprint'
import type { BlueprintSnapshotType, IngestRundown, VTContent } from '@sofie-automation/blueprints-integration'
import type { MongoQuery } from '@sofie-automation/corelib/dist/mongo'
import { importIngestRundown } from './ingest/http.js'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import type { RundownLayoutBase } from '@sofie-automation/meteor-lib/dist/collections/RundownLayouts'
import type { DBTriggeredActions } from '@sofie-automation/meteor-lib/dist/collections/TriggeredActions'
import { type MethodContext, MethodContextAPI } from './methodContext.js'
import { saveIntoDb, sumChanges } from '../lib/database.js'
import * as fs from 'fs'
import type { ExpectedPackageWorkStatus } from '@sofie-automation/corelib/dist/dataModel/ExpectedPackageWorkStatuses'
import {
	type PackageContainerPackageStatusDB,
	getPackageContainerPackageId,
} from '@sofie-automation/corelib/dist/dataModel/PackageContainerPackageStatus'
import { type PackageInfoDB, getPackageInfoId } from '@sofie-automation/corelib/dist/dataModel/PackageInfos'
import type { CoreRundownPlaylistSnapshot } from '@sofie-automation/corelib/dist/snapshots'
import { QueueStudioJob } from '../worker/worker.js'
import { StudioJobs } from '@sofie-automation/corelib/dist/worker/studio'
import { checkAccessToPlaylist, type VerifiedRundownPlaylistForUserAction } from '../security/check.js'
import { getSystemStorePath, PackageInfo } from '../coreSystem/index.js'
import { JSONBlobParse, JSONBlobStringify } from '@sofie-automation/shared-lib/dist/lib/JSONBlob'
import type {
	BlueprintId,
	ExpectedPackageId,
	PeripheralDeviceId,
	RundownPlaylistId,
	ShowStyleBaseId,
	SnapshotId,
	StudioId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import {
	Blueprints,
	CoreSystem,
	ExpectedPackageWorkStatuses,
	MediaObjects,
	PackageContainerPackageStatuses,
	PackageInfos,
	PeripheralDeviceCommands,
	PeripheralDevices,
	RundownLayouts,
	RundownPlaylists,
	ShowStyleBases,
	ShowStyleVariants,
	Snapshots,
	Studios,
	Timeline,
	TriggeredActions,
	UserActionsLog,
} from '../collections/index.js'
import { getCoreSystemAsync } from '../coreSystem/collection.js'
import { executePeripheralDeviceFunction } from './peripheralDevice/executeFunction.js'
import { verifyHashedToken } from './singleUseTokens.js'
import {
	type NrcsIngestDataCacheObjRundown,
	type NrcsIngestDataCacheObjSegment,
	type NrcsIngestDataCacheObjPart,
	NrcsIngestCacheType,
} from '@sofie-automation/corelib/dist/dataModel/NrcsIngestDataCache'
import type { UserPermissions } from '@sofie-automation/meteor-lib/dist/userPermissions'
import { assertConnectionHasOneOfPermissions, type RequestCredentials } from '../security/auth.js'
import { isInTestMode } from '../lib.js'
import { SofieError } from '@sofie-automation/corelib/dist/error'

const PERMISSIONS_FOR_SNAPSHOT_MANAGEMENT: Array<keyof UserPermissions> = ['configure']

interface RundownPlaylistSnapshot extends CoreRundownPlaylistSnapshot {
	versionExtended: string | undefined

	snapshot: SnapshotRundownPlaylist
	userActions: Array<UserActionsLogItem>
	mediaObjects: Array<MediaObject>

	expectedPackageWorkStatuses: Array<ExpectedPackageWorkStatus>
	packageContainerPackageStatuses: Array<PackageContainerPackageStatusDB>
	packageInfos: Array<PackageInfoDB>
}
interface SystemSnapshot {
	version: string
	versionExtended?: string
	options: SystemSnapshotOptions
	studioId: StudioId | null
	snapshot: SnapshotSystem
	studios: Array<DBStudio>
	showStyleBases: Array<DBShowStyleBase>
	showStyleVariants: Array<DBShowStyleVariant>
	blueprints?: Array<Blueprint> // optional, to be backwards compatible
	rundownLayouts?: Array<RundownLayoutBase> // optional, to be backwards compatible
	triggeredActions?: Array<DBTriggeredActions> // optional, to be backwards compatible
	devices: Array<PeripheralDevice>
	deviceCommands: Array<PeripheralDeviceCommand>
	coreSystem: ICoreSystem
	deviceSnaphots?: Array<DeviceSnapshot>
	timeline?: TimelineComplete[]
}
interface DebugSnapshot {
	version: string
	versionExtended?: string
	studioId?: StudioId
	snapshot: SnapshotDebug
	system: SystemSnapshot
	activeRundownPlaylists: Array<RundownPlaylistSnapshot>
	timeline: TimelineComplete[]
	userActionLog: Array<UserActionsLogItem>
	deviceSnaphots: Array<DeviceSnapshot>
}
interface DeviceSnapshot {
	deviceId: PeripheralDeviceId
	created: Time
	replyTime: Time
	content: any
}
type AnySnapshot = RundownPlaylistSnapshot | SystemSnapshot | DebugSnapshot

/**
 * Create a snapshot of all items related to the base system (all settings),
 * that means all studios, showstyles, peripheralDevices etc
 * If studioId is provided, only return items related to that studio
 * @param studioId (Optional) Only generate for a certain studio
 */
async function createSystemSnapshot(options: SystemSnapshotOptions): Promise<SystemSnapshot> {
	const snapshotId = getRandomId<SnapshotId>()
	const studioId = options.studioId ?? null
	logger.info(`Generating System snapshot "${snapshotId}"` + (studioId ? `for studio "${studioId}"` : ''))

	const coreSystem = await getCoreSystemAsync()
	if (!coreSystem) throw new SofieError(500, `coreSystem not set up`)

	let queryStudio: MongoQuery<DBStudio> = {}
	let queryShowStyleBases: MongoQuery<DBShowStyleBase> = {}
	let queryShowStyleVariants: MongoQuery<DBShowStyleVariant> = {}
	let queryRundownLayouts: MongoQuery<RundownLayoutBase> = {}
	let queryTriggeredActions: MongoQuery<DBTriggeredActions> = {}
	let queryDevices: MongoQuery<PeripheralDevice> = {}
	let queryBlueprints: MongoQuery<Blueprint> = {}

	if (studioId) queryStudio = { _id: studioId }
	const studios = await Studios.findFetchAsync(queryStudio)

	if (studioId) {
		const ids: ShowStyleBaseId[] = []
		for (const studio of studios) {
			ids.push(...studio.supportedShowStyleBase)
		}
		queryShowStyleBases = {
			_id: { $in: ids },
		}
	}
	const showStyleBases = await ShowStyleBases.findFetchAsync(queryShowStyleBases)

	const showStyleBaseIds = showStyleBases.map((s) => s._id)

	queryShowStyleVariants = { showStyleBaseId: { $in: showStyleBaseIds } }
	queryRundownLayouts = { showStyleBaseId: { $in: showStyleBaseIds } }
	queryTriggeredActions = { showStyleBaseIds: { $in: [null, ...showStyleBaseIds] } }

	if (studioId) queryDevices = { 'studioAndConfigId.studioId': studioId }

	const [showStyleVariants, rundownLayouts, devices, triggeredActions] = await Promise.all([
		ShowStyleVariants.findFetchAsync(queryShowStyleVariants),
		RundownLayouts.findFetchAsync(queryRundownLayouts),
		PeripheralDevices.findFetchAsync(queryDevices),
		TriggeredActions.findFetchAsync(queryTriggeredActions),
	])

	if (studioId) {
		const blueprintIds: BlueprintId[] = []
		for (const showStyleBase of showStyleBases) {
			blueprintIds.push(showStyleBase.blueprintId)
		}
		queryBlueprints = {
			_id: { $in: blueprintIds },
		}
	}
	const blueprints = await Blueprints.findFetchAsync(queryBlueprints)

	const deviceCommands = await PeripheralDeviceCommands.findFetchAsync({
		deviceId: { $in: devices.map((device) => device._id) },
	})

	const deviceSnaphots = options.withDeviceSnapshots ? await fetchDeviceSnapshots(devices) : undefined

	logger.info(`Snapshot generation done`)
	return {
		version: CURRENT_SYSTEM_VERSION,
		versionExtended: PackageInfo.versionExtended || PackageInfo.version || 'UNKNOWN',
		options,
		studioId: studioId,
		snapshot: {
			_id: snapshotId,
			type: SnapshotType.SYSTEM,
			created: getCurrentTime(),
			name: `System` + (studioId ? `_${studioId}` : ''),
			longname: `System` + (studioId ? `_${studioId}` : '') + `_${formatDateTime(getCurrentTime())}`,
			version: CURRENT_SYSTEM_VERSION,
		},
		studios,
		showStyleBases,
		showStyleVariants,
		blueprints,
		rundownLayouts,
		triggeredActions,
		devices,
		coreSystem,
		deviceCommands: deviceCommands,
		deviceSnaphots,
	}
}

/**
 * Create a snapshot of active rundowns related to a studio and all related data, for debug purposes
 * @param studioId
 */
async function createDebugSnapshot(studioId: StudioId): Promise<DebugSnapshot> {
	const snapshotId = getRandomId<SnapshotId>()
	logger.info(`Generating Debug snapshot "${snapshotId}" for studio "${studioId}"`)

	const studio = await Studios.findOneAsync(studioId)
	if (!studio) throw new SofieError(404, `Studio ${studioId} not found`)

	const systemSnapshot = await createSystemSnapshot({ studioId, withDeviceSnapshots: true })

	const activePlaylists = await RundownPlaylists.findFetchAsync({
		studioId: studio._id,
		activationId: { $exists: true },
	})

	const activePlaylistSnapshots = await Promise.all(
		activePlaylists.map(async (playlist) =>
			createRundownPlaylistSnapshot(playlist, { withArchivedDocuments: true })
		)
	)

	const timeline = await Timeline.findFetchAsync({})
	const userActionLogLatest = await UserActionsLog.findFetchAsync({
		timestamp: {
			$gt: getCurrentTime() - 1000 * 3600 * 3, // latest 3 hours
		},
	})

	logger.info(`Snapshot generation done`)
	return {
		version: CURRENT_SYSTEM_VERSION,
		versionExtended: PackageInfo.versionExtended || PackageInfo.version || 'UNKNOWN',
		studioId: studioId,
		snapshot: {
			_id: snapshotId,
			type: SnapshotType.DEBUG,
			created: getCurrentTime(),
			name: `Debug: ${studioId}`,
			longname: `Debug_${studioId}_${formatDateTime(getCurrentTime())}`,
			version: CURRENT_SYSTEM_VERSION,
		},
		system: systemSnapshot,
		activeRundownPlaylists: activePlaylistSnapshots,
		timeline: timeline,
		userActionLog: userActionLogLatest,
		deviceSnaphots: systemSnapshot.deviceSnaphots ?? [],
	}
}

async function fetchDeviceSnapshots(devices: Array<PeripheralDevice>): Promise<DeviceSnapshot[]> {
	return _.compact(
		await Promise.all(
			devices.map(async (device) => {
				if (device.connected && device.subType === PERIPHERAL_SUBTYPE_PROCESS) {
					const startTime = getCurrentTime()

					const deviceSnapshot = await executePeripheralDeviceFunction(device._id, 'getSnapshot')

					logger.info('Got snapshot from device "' + device._id + '"')
					return {
						deviceId: device._id,
						created: startTime,
						replyTime: getCurrentTime(),
						content: deviceSnapshot,
					}
				}
				return null
			})
		)
	)
}

function getPiecesMediaObjects(pieces: PieceGeneric[]): string[] {
	return _.compact(pieces.map((piece) => (piece.content as VTContent | undefined)?.fileName))
}

async function createRundownPlaylistSnapshot(
	playlist: VerifiedRundownPlaylistForUserAction,
	options: PlaylistSnapshotOptions,
	reason?: string
): Promise<RundownPlaylistSnapshot> {
	/** Max count of one type of items to include in the snapshot */
	const LIMIT_COUNT = 500

	const snapshotId = getRandomId<SnapshotId>()
	logger.info(
		`Generating ${
			options.withArchivedDocuments ? 'full ' : ''
		}RundownPlaylist snapshot "${snapshotId}" for RundownPlaylist "${playlist._id}"`
	)

	const queuedJob = await QueueStudioJob(StudioJobs.GeneratePlaylistSnapshot, playlist.studioId, {
		playlistId: playlist._id,
		full: !!options.withArchivedDocuments,
		withTimeline: !!options.withTimeline,
		snapshotId,
		reason,
	})
	const coreResult = await queuedJob.complete
	const coreSnapshot: CoreRundownPlaylistSnapshot = JSONBlobParse(coreResult.snapshotJson)

	const mediaObjectIds: Array<string> = [
		...getPiecesMediaObjects(coreSnapshot.pieces),
		...getPiecesMediaObjects(coreSnapshot.adLibPieces),
		...getPiecesMediaObjects(coreSnapshot.baselineAdlibs),
	]
	const pMediaObjects = MediaObjects.findFetchAsync({
		studioId: playlist.studioId,
		mediaId: { $in: mediaObjectIds },
	})

	const rundownIds = unprotectStringArray(coreSnapshot.rundowns.map((i) => i._id))
	const pUserActions = UserActionsLog.findFetchAsync({
		args: {
			$regex:
				`.*(` +
				rundownIds
					.concat(unprotectString(playlist._id))
					.map((i) => `"${i}"`)
					.join('|') +
				`).*`,
		},
	})

	const pExpectedPackageWorkStatuses = ExpectedPackageWorkStatuses.findFetchAsync(
		{
			studioId: playlist.studioId,
		},
		{
			limit: LIMIT_COUNT,
		}
	)
	const pPackageContainerPackageStatuses = PackageContainerPackageStatuses.findFetchAsync(
		{
			studioId: playlist.studioId,
		},
		{
			limit: LIMIT_COUNT,
		}
	)
	const pPackageInfos = PackageInfos.findFetchAsync(
		{
			studioId: playlist.studioId,
		},
		{
			limit: LIMIT_COUNT,
		}
	)

	const [mediaObjects, userActions, expectedPackageWorkStatuses, packageContainerPackageStatuses, packageInfos] =
		await Promise.all([
			pMediaObjects,
			pUserActions,
			pExpectedPackageWorkStatuses,
			pPackageContainerPackageStatuses,
			pPackageInfos,
		])

	return {
		...coreSnapshot,
		versionExtended: PackageInfo.versionExtended || PackageInfo.version || 'UNKNOWN',
		snapshot: {
			_id: snapshotId,
			created: getCurrentTime(),
			type: SnapshotType.RUNDOWNPLAYLIST,
			playlistId: playlist._id,
			studioId: playlist.studioId,
			name: playlist.name,
			longname: `Rundown_${playlist.name}_${playlist._id}_${formatDateTime(getCurrentTime())}`,
			version: CURRENT_SYSTEM_VERSION,
		},

		// Add on some collections that the worker is unaware of
		mediaObjects,
		userActions,
		expectedPackageWorkStatuses,
		packageContainerPackageStatuses,
		packageInfos,
	}
}

async function storeSnaphot(snapshot: { snapshot: SnapshotBase }, comment: string): Promise<SnapshotId> {
	const storePath = getSystemStorePath()
	const fileName = fixValidPath(snapshot.snapshot.longname) + '.json'
	const filePath = Path.join(storePath, fileName)

	const str = JSON.stringify(snapshot)

	// Store to the persistant file storage
	logger.info(`Save snapshot file ${filePath}`)
	if (!isInTestMode()) {
		// If we're running in a unit-test, don't write to disk
		await fs.promises.writeFile(filePath, str)
	}

	const id = await Snapshots.insertAsync({
		_id: protectString<SnapshotId>(fileName),
		fileName: fileName,
		type: snapshot.snapshot.type,
		created: snapshot.snapshot.created,
		name: snapshot.snapshot.name,
		longname: snapshot.snapshot.longname,
		description: snapshot.snapshot.description,
		version: CURRENT_SYSTEM_VERSION,
		comment: comment,
	})

	return id
}
async function retreiveSnapshot(snapshotId: SnapshotId, cred: RequestCredentials | null): Promise<AnySnapshot> {
	assertConnectionHasOneOfPermissions(cred, ...PERMISSIONS_FOR_SNAPSHOT_MANAGEMENT)

	const snapshot = await Snapshots.findOneAsync(snapshotId)
	if (!snapshot) throw new SofieError(404, `Snapshot not found!`)

	const storePath = getSystemStorePath()
	const filePath = Path.join(storePath, snapshot.fileName)

	const dataStr = !isInTestMode() // If we're running in a unit-test, don't access files
		? await fs.promises.readFile(filePath, { encoding: 'utf8' })
		: ''

	const readSnapshot = JSON.parse(dataStr)

	return readSnapshot
}

async function restoreFromSnapshot(
	/** The snapshot data to restore */
	snapshot: AnySnapshot,
	/** Whether to restore debug data (used in debugging) */
	restoreDebugData: boolean
): Promise<void> {
	// Determine what kind of snapshot

	// Then, continue as if it's a normal snapshot:
	if (!snapshot.snapshot) throw new SofieError(500, `Restore input data is not a snapshot (${_.keys(snapshot)})`)

	if (snapshot.snapshot.type === SnapshotType.RUNDOWNPLAYLIST) {
		const playlistSnapshot = snapshot as RundownPlaylistSnapshot

		if (!isVersionSupported(parseVersion(playlistSnapshot.version || '0.18.0'))) {
			throw new SofieError(400, `Cannot restore, the snapshot comes from an older, unsupported version of Sofie`)
		}

		const studioId = await getStudioIdFromPlaylistSnapshot(playlistSnapshot)

		// A snapshot of a rundownPlaylist
		return restoreFromRundownPlaylistSnapshot(snapshot as RundownPlaylistSnapshot, studioId, restoreDebugData)
	} else if (snapshot.snapshot.type === SnapshotType.SYSTEM) {
		// A snapshot of a system
		return restoreFromSystemSnapshot(snapshot as SystemSnapshot)
	} else {
		throw new SofieError(402, `Unknown snapshot type "${snapshot.snapshot.type}"`)
	}
}

async function getStudioIdFromPlaylistSnapshot(playlistSnapshot: RundownPlaylistSnapshot): Promise<StudioId> {
	// TODO: Improve this. This matches the 'old' behaviour
	const studios = await Studios.findFetchAsync({})
	const snapshotStudioExists = studios.find((studio) => studio._id === playlistSnapshot.playlist.studioId)
	const studioId = snapshotStudioExists ? playlistSnapshot.playlist.studioId : studios[0]?._id
	if (!studioId) throw new SofieError(500, `No Studio found`)
	return studioId
}
/** Read the ingest data from a snapshot and pipe it into blueprints */
async function ingestFromSnapshot(
	/** The snapshot data to restore */
	snapshot: AnySnapshot
): Promise<void> {
	// Determine what kind of snapshot
	if (!snapshot.snapshot) throw new SofieError(500, `Restore input data is not a snapshot (${_.keys(snapshot)})`)
	if (snapshot.snapshot.type === SnapshotType.RUNDOWNPLAYLIST) {
		const playlistSnapshot = snapshot as RundownPlaylistSnapshot

		const studioId = await getStudioIdFromPlaylistSnapshot(playlistSnapshot)

		// Read the ingestData from the snapshot
		const ingestData = playlistSnapshot.ingestData

		const rundownData = ingestData.filter(
			(e) => e.type === NrcsIngestCacheType.RUNDOWN
		) as NrcsIngestDataCacheObjRundown[]
		const segmentData = ingestData.filter(
			(e) => e.type === NrcsIngestCacheType.SEGMENT
		) as NrcsIngestDataCacheObjSegment[]
		const partData = ingestData.filter((e) => e.type === NrcsIngestCacheType.PART) as NrcsIngestDataCacheObjPart[]

		if (rundownData.length === 0) throw new SofieError(402, `No rundowns found in ingestData`)

		for (const seg of segmentData) {
			seg.data.parts = partData
				.filter((e) => e.segmentId === seg.segmentId)
				.map((e) => e.data)
				.sort((a, b) => b.rank - a.rank)
		}

		for (let i = 0; i < rundownData.length; i++) {
			const rundown = rundownData[i]

			const segmentsInRundown = segmentData.filter((e) => e.rundownId === rundown.rundownId)

			const ingestRundown: IngestRundown = rundown.data
			ingestRundown.segments = segmentsInRundown.map((s) => s.data).sort((a, b) => b.rank - a.rank)

			await importIngestRundown(studioId, ingestRundown)
		}
	} else {
		throw new SofieError(
			402,
			`Unable to ingest a snapshot of type "${snapshot.snapshot.type}", did you mean to restore it?`
		)
	}
}

async function restoreFromRundownPlaylistSnapshot(
	snapshot: RundownPlaylistSnapshot,
	studioId: StudioId,
	/** Whether to restore debug data (PackageInfo, PackageOnPackageContainer etc, used in debugging) */
	restoreDebugData: boolean
): Promise<void> {
	if (!isVersionSupported(parseVersion(snapshot.version || '0.18.0'))) {
		throw new SofieError(400, `Cannot restore, the snapshot comes from an older, unsupported version of Sofie`)
	}

	const queuedJob = await QueueStudioJob(StudioJobs.RestorePlaylistSnapshot, studioId, {
		snapshotJson: JSONBlobStringify(omit(snapshot, 'mediaObjects', 'userActions')),
	})
	const restoreResult = await queuedJob.complete

	if (restoreDebugData) {
		const expectedPackageIdMap = new Map<ExpectedPackageId, ExpectedPackageId>(
			restoreResult.remappedIds.expectedPackageId
		)

		const mediaObjects = snapshot.mediaObjects.map((o) => {
			return {
				...o,
				studioId,
			}
		})
		const expectedPackageWorkStatuses = snapshot.expectedPackageWorkStatuses.map((o) => {
			return {
				...o,
				studioId,
				fromPackages: o.fromPackages.map((p) => ({
					...p,
					id: expectedPackageIdMap.get(p.id) || p.id,
				})),
			}
		})
		const packageContainerPackageStatuses = snapshot.packageContainerPackageStatuses.map((o) => {
			const packageId = expectedPackageIdMap.get(o.packageId) || o.packageId

			const id = getPackageContainerPackageId(studioId, o.containerId, packageId)
			return {
				...o,
				_id: id,
				studioId,
				packageId: packageId,
			}
		})
		const packageInfos = snapshot.packageInfos.map((o) => {
			const packageId = expectedPackageIdMap.get(o.packageId) || o.packageId
			const id = getPackageInfoId(packageId, o.type)
			return {
				...o,
				_id: id,
				studioId,
				packageId,
			}
		})

		// Restore the collections that the worker is unaware of
		await Promise.all([
			saveIntoDb(MediaObjects, { _id: { $in: mediaObjects.map((o) => o._id) } }, mediaObjects),
			// userActions
			saveIntoDb(
				ExpectedPackageWorkStatuses,
				{
					_id: {
						$in: _.map(expectedPackageWorkStatuses, (o) => o._id),
					},
				},
				expectedPackageWorkStatuses
			),
			saveIntoDb(
				PackageContainerPackageStatuses,
				{
					_id: {
						$in: _.map(packageContainerPackageStatuses, (o) => o._id),
					},
				},
				packageContainerPackageStatuses
			),
			saveIntoDb(PackageInfos, { _id: { $in: _.map(snapshot.packageInfos, (o) => o._id) } }, packageInfos),
		])
	}
}

async function restoreFromSystemSnapshot(snapshot: SystemSnapshot): Promise<void> {
	logger.info(`Restoring from system snapshot "${snapshot.snapshot.name}"`)
	const studioId = snapshot.studioId

	if (!isVersionSupported(parseVersion(snapshot.version || '0.18.0'))) {
		throw new SofieError(400, `Cannot restore, the snapshot comes from an older, unsupported version of Sofie`)
	}
	if (snapshot.blueprints) {
		snapshot.blueprints = _.map(snapshot.blueprints, (bp) => {
			bp.hasCode = !!bp.code
			return bp
		})
	}

	const changes = sumChanges(
		...(await Promise.all([
			saveIntoDb(Studios, studioId ? { _id: studioId } : {}, snapshot.studios),
			saveIntoDb(ShowStyleBases, {}, snapshot.showStyleBases),
			saveIntoDb(ShowStyleVariants, {}, snapshot.showStyleVariants),
			snapshot.blueprints ? saveIntoDb(Blueprints, {}, snapshot.blueprints) : null,
			snapshot.rundownLayouts ? saveIntoDb(RundownLayouts, {}, snapshot.rundownLayouts) : null,
			snapshot.triggeredActions ? saveIntoDb(TriggeredActions, {}, snapshot.triggeredActions) : null,
			saveIntoDb(PeripheralDevices, studioId ? { 'studioAndConfigId.studioId': studioId } : {}, snapshot.devices),
			saveIntoDb(CoreSystem, {}, [snapshot.coreSystem]),
		]))
	)
	// saveIntoDb(PeripheralDeviceCommands, {}, snapshot.deviceCommands) // ignored

	logger.info(
		`Restore done (added ${changes.added}, updated ${changes.updated}, removed ${changes.removed} documents)`
	)
}
/** Take and store a system snapshot */
export async function storeSystemSnapshot(
	context: MethodContext,
	options: SystemSnapshotOptions,
	reason: string
): Promise<SnapshotId> {
	check(options.studioId, z.string().optional())

	assertConnectionHasOneOfPermissions(context.connection, ...PERMISSIONS_FOR_SNAPSHOT_MANAGEMENT)

	return internalStoreSystemSnapshot(options, reason)
}
/**
 * Runs {@link StudioJobs.OnSystemSnapshotCreated} for each studio after a snapshot is stored.
 *
 * Studio-scoped system snapshots run one job; full-system snapshots run one job per studio in the snapshot.
 * Waits for each blueprint hook to finish; hook failures are logged and do not fail snapshot storage.
 */
async function queueOnSystemSnapshotCreatedJobs(
	storedId: SnapshotId,
	reason: string,
	type: BlueprintSnapshotType,
	options: SystemSnapshotOptions,
	studioIds: StudioId[]
): Promise<void> {
	const fullSystem = !options.studioId

	for (const studioId of studioIds) {
		try {
			const job = await QueueStudioJob(StudioJobs.OnSystemSnapshotCreated, studioId, {
				snapshotId: storedId,
				reason,
				type,
				options: {
					studioId,
					withDeviceSnapshots: options.withDeviceSnapshots,
					fullSystem,
				},
			})
			await job.complete
		} catch (err) {
			logger.error(
				`OnSystemSnapshotCreated failed for snapshot ${storedId} (studio ${studioId}, withDeviceSnapshots=${options.withDeviceSnapshots}): ${stringifyError(err)}`
			)
		}
	}
}

/** Take and store a system snapshot. For internal use only, performs no access control. */
export async function internalStoreSystemSnapshot(options: SystemSnapshotOptions, reason: string): Promise<SnapshotId> {
	check(options.studioId, z.string().optional())

	const s = await createSystemSnapshot(options)
	const storedId = await storeSnaphot(s, reason)

	// Full-system snapshots: one blueprint hook job per studio in the snapshot
	const studioIds = options.studioId ? [options.studioId] : s.studios.map((studio) => studio._id)
	if (studioIds.length > 0) {
		await queueOnSystemSnapshotCreatedJobs(storedId, reason, 'system', options, studioIds)
	}

	return storedId
}
export async function storeRundownPlaylistSnapshot(
	playlist: VerifiedRundownPlaylistForUserAction,
	options: PlaylistSnapshotOptions,
	reason: string
): Promise<SnapshotId> {
	const s = await createRundownPlaylistSnapshot(playlist, options, reason)
	return storeSnaphot(s, reason)
}
export async function internalStoreRundownPlaylistSnapshot(
	playlist: DBRundownPlaylist,
	options: PlaylistSnapshotOptions,
	reason: string
): Promise<SnapshotId> {
	const s = await createRundownPlaylistSnapshot(playlist, options, reason)
	return storeSnaphot(s, reason)
}
export async function storeDebugSnapshot(
	context: MethodContext,
	hashedToken: string,
	studioId: StudioId,
	reason: string
): Promise<SnapshotId> {
	check(studioId, z.string())
	check(hashedToken, z.string())
	if (!verifyHashedToken(hashedToken)) {
		throw new SofieError(401, `Restart token is invalid or has expired`)
	}

	assertConnectionHasOneOfPermissions(context.connection, ...PERMISSIONS_FOR_SNAPSHOT_MANAGEMENT)

	const s = await createDebugSnapshot(studioId)
	const storedId = await storeSnaphot(s, reason)

	await queueOnSystemSnapshotCreatedJobs(storedId, reason, 'debug', { studioId, withDeviceSnapshots: true }, [
		studioId,
	])

	return storedId
}
export async function restoreSnapshot(
	context: MethodContext,
	snapshotId: SnapshotId,
	restoreDebugData: boolean
): Promise<void> {
	check(snapshotId, z.string())

	const snapshot = await retreiveSnapshot(snapshotId, context.connection)
	return restoreFromSnapshot(snapshot, restoreDebugData)
}
export async function removeSnapshot(context: MethodContext, snapshotId: SnapshotId): Promise<void> {
	check(snapshotId, z.string())

	assertConnectionHasOneOfPermissions(context.connection, ...PERMISSIONS_FOR_SNAPSHOT_MANAGEMENT)

	logger.info(`Removing snapshot ${snapshotId}`)

	const snapshot = await Snapshots.findOneAsync(snapshotId)
	if (!snapshot) throw new SofieError(404, `Snapshot "${snapshotId}" not found!`)

	if (snapshot.fileName) {
		// remove from disk
		const storePath = getSystemStorePath()
		const filePath = Path.join(storePath, snapshot.fileName)
		try {
			logger.info(`Removing snapshot file ${filePath}`)

			if (!isInTestMode()) {
				// If we're running in a unit-test, don't access files
				await fs.promises.unlink(filePath)
			}
		} catch (e) {
			// Log the error, but continue
			logger.error('Error in removeSnapshot')
			logger.error(e)
		}
	}
	await Snapshots.removeAsync(snapshot._id)
}

export const snapshotPrivateApiRouter = new KoaRouter()

// Setup endpoints:
async function handleKoaResponse(
	ctx: Koa.ParameterizedContext,
	snapshotFcn: () => Promise<{ snapshot: SnapshotBase }>
) {
	try {
		const snapshot = await snapshotFcn()

		ctx.response.type = 'application/json'
		ctx.response.attachment(`${snapshot.snapshot.longname || snapshot.snapshot.name}.json`)
		ctx.response.status = 200
		ctx.response.body = JSON.stringify(snapshot, null, 4)
	} catch (e) {
		ctx.response.type = 'text/plain'
		ctx.response.status = e instanceof SofieError ? e.error : 500
		ctx.response.body = 'Error: ' + stringifyError(e)

		if (ctx.response.status !== 404) {
			logger.error(stringifyError(e))
		}
	}
}

snapshotPrivateApiRouter.post(
	'/restore',
	bodyParser({
		jsonLimit: '200mb', // Arbitrary limit
	}),
	async (ctx) => {
		assertConnectionHasOneOfPermissions(ctx, ...PERMISSIONS_FOR_SNAPSHOT_MANAGEMENT)

		const content = 'ok'
		try {
			ctx.response.type = 'text/plain'

			if (ctx.request.type !== 'application/json')
				throw new SofieError(400, 'Restore Snapshot: Invalid content-type')

			const snapshot = ctx.request.body as any
			if (!snapshot) throw new SofieError(400, 'Restore Snapshot: Missing request body')

			const restoreDebugData = ctx.headers['restore-debug-data'] === '1'
			const ingestSnapshotData = ctx.headers['ingest-snapshot-data'] === '1'

			if (typeof snapshot !== 'object' || snapshot === null)
				throw new SofieError(500, `Restore input data is not an object`)

			if (ingestSnapshotData) {
				await ingestFromSnapshot(snapshot)
			} else {
				await restoreFromSnapshot(snapshot, restoreDebugData)
			}

			ctx.response.status = 200
			ctx.response.body = content
		} catch (e) {
			ctx.response.type = 'text/plain'
			ctx.response.status = e instanceof SofieError ? e.error : 500
			ctx.response.body = 'Error: ' + stringifyError(e)

			if (ctx.response.status !== 404) {
				logger.error(stringifyError(e))
			}
		}
	}
)

// Retrieve snapshot:
snapshotPrivateApiRouter.get('/retrieve/:snapshotId', async (ctx) => {
	return handleKoaResponse(ctx, async () => {
		const snapshotId = ctx.params.snapshotId
		check(snapshotId, z.string())
		return retreiveSnapshot(protectString<SnapshotId>(snapshotId), ctx)
	})
})

export class ServerSnapshotAPI extends MethodContextAPI implements NewSnapshotAPI {
	async storeSystemSnapshot(hashedToken: string, studioId: StudioId | null, reason: string): Promise<SnapshotId> {
		if (!verifyHashedToken(hashedToken)) {
			throw new SofieError(401, `Idempotency token is invalid or has expired`)
		}
		return storeSystemSnapshot(this, { studioId: studioId ?? undefined }, reason)
	}
	async storeRundownPlaylist(
		hashedToken: string,
		playlistId: RundownPlaylistId,
		reason: string
	): Promise<SnapshotId> {
		if (!verifyHashedToken(hashedToken)) {
			throw new SofieError(401, `Idempotency token is invalid or has expired`)
		}
		check(playlistId, z.string())
		const playlist = await checkAccessToPlaylist(this.connection, playlistId)
		return storeRundownPlaylistSnapshot(playlist, {}, reason)
	}
	async storeDebugSnapshot(hashedToken: string, studioId: StudioId, reason: string): Promise<SnapshotId> {
		return storeDebugSnapshot(this, hashedToken, studioId, reason)
	}
	async restoreSnapshot(snapshotId: SnapshotId, restoreDebugData: boolean): Promise<void> {
		return restoreSnapshot(this, snapshotId, restoreDebugData)
	}
	async removeSnapshot(snapshotId: SnapshotId): Promise<void> {
		return removeSnapshot(this, snapshotId)
	}
}
