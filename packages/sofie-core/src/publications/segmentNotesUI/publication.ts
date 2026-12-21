import { z } from 'zod'
import type {
	PartInstanceId,
	RundownId,
	RundownPlaylistId,
	SegmentId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { MongoFieldSpecifierOnesStrict } from '@sofie-automation/corelib/dist/mongo'
import type { ReadonlyDeep } from 'type-fest'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import { CustomCollectionName } from '@sofie-automation/corelib/dist/dataModel/Collections'
import type { UISegmentNote } from '@sofie-automation/corelib/dist/dataModel/Notes'
import type { DBNotificationObj } from '@sofie-automation/corelib/dist/dataModel/Notifications'
import type { DBPartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import { type Rundown, getRundownNrcsName } from '@sofie-automation/corelib/dist/dataModel/Rundown'
import type { DBSegment } from '@sofie-automation/corelib/dist/dataModel/Segment'
import { groupByToMap, literal, normalizeArrayToMap } from '@sofie-automation/corelib/dist/lib'
import {
	type CustomPublishCollection,
	setUpCollectionOptimizedObserver,
	type SetupObserversResult,
	type TriggerUpdate,
} from '../../lib/customPublication/index.js'
import { logger } from '../../logging.js'
import {
	type ContentCache,
	createReactiveContentCache,
	type PartFields,
	type PartInstanceFields,
	type RundownFields,
	type SegmentFields,
} from './reactiveContentCache.js'
import { RundownsObserver } from '../lib/rundownsObserver.js'
import { RundownContentObserver } from './rundownContentObserver.js'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { generateNotesForSegment } from './generateNotesForSegment.js'
import { RundownPlaylists } from '../../collections/index.js'
import { check } from '../../lib/check.js'
import { triggerWriteAccessBecauseNoCheckNecessary } from '../../security/securityVerify.js'
import type { PublicationRegistry } from '../../publicationRegistry.js'

interface UISegmentNotesArgs {
	readonly playlistId: RundownPlaylistId
}

export interface UISegmentNotesState {
	contentCache: ReadonlyDeep<ContentCache>
}

interface UISegmentNotesUpdateProps {
	newCache: ContentCache

	invalidateRundownIds: RundownId[]
	invalidateSegmentIds: SegmentId[]
}

type RundownPlaylistFields = '_id' | 'studioId'
const rundownPlaylistFieldSpecifier = literal<
	MongoFieldSpecifierOnesStrict<Pick<DBRundownPlaylist, RundownPlaylistFields>>
>({
	_id: 1,
	studioId: 1,
})

/** Find the Segment a Notification belongs to, through its PartInstance */
export function getSegmentIdsForNotification(
	cache: Pick<ReadonlyDeep<ContentCache>, 'PartInstances'>,
	doc: Pick<DBNotificationObj, 'relatedTo'>
): SegmentId[] {
	if (!('partInstanceId' in doc.relatedTo)) return []
	const partInstance = cache.PartInstances.findOne(doc.relatedTo.partInstanceId)
	return partInstance ? [partInstance.segmentId] : []
}

async function setupUISegmentNotesPublicationObservers(
	args: ReadonlyDeep<UISegmentNotesArgs>,
	triggerUpdate: TriggerUpdate<UISegmentNotesUpdateProps>
): Promise<SetupObserversResult> {
	const playlist = (await RundownPlaylists.findOneAsync(args.playlistId, {
		projection: rundownPlaylistFieldSpecifier,
	})) as Pick<DBRundownPlaylist, RundownPlaylistFields> | undefined
	if (!playlist) throw new Error(`RundownPlaylist "${args.playlistId}" not found!`)

	const rundownsObserver = await RundownsObserver.createForPlaylist(
		playlist.studioId,
		playlist._id,
		async (rundownIds) => {
			logger.silly(`Creating new RundownContentObserver`)

			// TODO - can this be done cheaper?
			const cache = createReactiveContentCache()

			// Push update
			triggerUpdate({ newCache: cache })

			const obs1 = await RundownContentObserver.create(playlist.studioId, rundownIds, cache)

			const getSegmentIdForNotification = (doc: Pick<DBNotificationObj, 'relatedTo'>) =>
				getSegmentIdsForNotification(cache, doc)

			const innerQueries = [
				cache.Segments.observeChanges({
					added: (id) => triggerUpdate({ invalidateSegmentIds: [id] }),
					changed: (id) => triggerUpdate({ invalidateSegmentIds: [id] }),
					removed: (id) => triggerUpdate({ invalidateSegmentIds: [id] }),
				}),
				cache.Parts.observe({
					added: (doc) => triggerUpdate({ invalidateSegmentIds: [doc.segmentId] }),
					changed: (doc, oldDoc) =>
						triggerUpdate({ invalidateSegmentIds: [doc.segmentId, oldDoc.segmentId] }),
					removed: (doc) => triggerUpdate({ invalidateSegmentIds: [doc.segmentId] }),
				}),
				cache.PartInstances.observe({
					added: (doc) => triggerUpdate({ invalidateSegmentIds: [doc.segmentId] }),
					changed: (doc, oldDoc) =>
						triggerUpdate({ invalidateSegmentIds: [doc.segmentId, oldDoc.segmentId] }),
					removed: (doc) => triggerUpdate({ invalidateSegmentIds: [doc.segmentId] }),
				}),
				cache.Notifications.observe({
					added: (doc) => triggerUpdate({ invalidateSegmentIds: getSegmentIdForNotification(doc) }),
					changed: (doc, oldDoc) =>
						triggerUpdate({
							invalidateSegmentIds: [
								...getSegmentIdForNotification(doc),
								...getSegmentIdForNotification(oldDoc),
							],
						}),
					removed: (doc) => triggerUpdate({ invalidateSegmentIds: getSegmentIdForNotification(doc) }),
				}),
				cache.Rundowns.observeChanges({
					added: (id) => triggerUpdate({ invalidateRundownIds: [id] }),
					changed: (id) => triggerUpdate({ invalidateRundownIds: [id] }),
					removed: (id) => triggerUpdate({ invalidateRundownIds: [id] }),
				}),
			]

			return () => {
				obs1.dispose()

				for (const query of innerQueries) {
					query.stop()
				}
			}
		}
	)

	// Set up observers:
	return [rundownsObserver]
}

export async function manipulateUISegmentNotesPublicationData(
	args: UISegmentNotesArgs,
	state: Partial<UISegmentNotesState>,
	collection: CustomPublishCollection<UISegmentNote>,
	updateProps: Partial<ReadonlyDeep<UISegmentNotesUpdateProps>> | undefined
): Promise<void> {
	// Prepare data for publication:

	// We know that `collection` does diffing when 'commiting' all of the changes we have made
	// meaning that for anything we will call `replace()` on, we can `remove()` it first for no extra cost

	if (updateProps?.newCache !== undefined) {
		state.contentCache = updateProps.newCache ?? undefined
	}

	if (!state.contentCache) {
		// Remove all the notes
		collection.remove(null)

		return
	}

	const updateContext = compileUpdateNotesData(state.contentCache)

	const updateAll = !updateProps || !!updateProps?.newCache
	if (updateAll) {
		// Remove all the notes
		collection.remove(null)

		state.contentCache.Segments.findFetch({}).forEach((segment) => {
			updateNotesForSegment(args, updateContext, collection, segment)
		})
	} else {
		const regenerateForSegmentIds = new Set(updateProps.invalidateSegmentIds)

		// Figure out the Rundowns which have changed, but may not have updated the segments/parts
		const changedRundownIdsSet = new Set(updateProps.invalidateRundownIds)
		if (changedRundownIdsSet.size > 0) {
			state.contentCache.Segments.findFetch({}).forEach((segment) => {
				if (changedRundownIdsSet.has(segment.rundownId)) {
					regenerateForSegmentIds.add(segment._id)
				}
			})
		}

		// Remove ones from segments being regenerated
		if (regenerateForSegmentIds.size > 0) {
			collection.remove((doc) => regenerateForSegmentIds.has(doc.segmentId))

			// Generate notes for each segment
			for (const segmentId of regenerateForSegmentIds) {
				const segment = state.contentCache.Segments.findOne(segmentId)

				if (segment) {
					updateNotesForSegment(args, updateContext, collection, segment)
				} else {
					// Notes have already been removed
				}
			}
		}
	}
}

interface UpdateNotesData {
	rundownsCache: Map<RundownId, Pick<Rundown, RundownFields>>
	parts: Map<SegmentId, Pick<DBPart, PartFields>[]>
	partInstances: Map<SegmentId, Pick<DBPartInstance, PartInstanceFields>[]>
	notifications: Map<PartInstanceId, DBNotificationObj[]>
}
function compileUpdateNotesData(cache: ReadonlyDeep<ContentCache>): UpdateNotesData {
	const notifications = new Map<PartInstanceId, DBNotificationObj[]>()
	for (const notification of cache.Notifications.findFetch({})) {
		if (!('partInstanceId' in notification.relatedTo)) continue

		let list = notifications.get(notification.relatedTo.partInstanceId)
		if (!list) {
			list = []
			notifications.set(notification.relatedTo.partInstanceId, list)
		}
		list.push(notification as DBNotificationObj)
	}

	return {
		rundownsCache: normalizeArrayToMap(cache.Rundowns.findFetch({}), '_id'),
		parts: groupByToMap(cache.Parts.findFetch({}), 'segmentId'),
		partInstances: groupByToMap(cache.PartInstances.findFetch({}), 'segmentId'),
		notifications,
	}
}

function updateNotesForSegment(
	args: UISegmentNotesArgs,
	state: UpdateNotesData,
	collection: CustomPublishCollection<UISegmentNote>,
	segment: Pick<DBSegment, SegmentFields>
) {
	const notesForSegment = generateNotesForSegment(
		args.playlistId,
		segment,
		getRundownNrcsName(state.rundownsCache.get(segment.rundownId)),
		state.parts.get(segment._id) ?? [],
		state.partInstances.get(segment._id) ?? [],
		state.notifications
	)

	// Insert generated notes
	for (const note of notesForSegment) {
		collection.replace(note)
	}
}

export function registerSegmentNotesUIPublications(registry: PublicationRegistry): void {
	registry.customPublish(
		CorelibPubSub.uiSegmentNotes,
		CustomCollectionName.UISegmentNotes,
		async (_context, pub, playlistId: RundownPlaylistId | null) => {
			check(playlistId, z.string().nullish())

			triggerWriteAccessBecauseNoCheckNecessary()

			if (!playlistId) {
				logger.info(`Pub.${CustomCollectionName.UISegmentNotes}: Not playlistId`)
				return
			}

			await setUpCollectionOptimizedObserver<
				UISegmentNote,
				UISegmentNotesArgs,
				UISegmentNotesState,
				UISegmentNotesUpdateProps
			>(
				`pub_${CorelibPubSub.uiSegmentNotes}_${playlistId}`,
				{ playlistId },
				setupUISegmentNotesPublicationObservers,
				manipulateUISegmentNotesPublicationData,
				pub,
				100
			)
		}
	)
}
