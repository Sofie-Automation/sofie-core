import { InMemoryMongoCollection } from '@sofie-automation/corelib/dist/memoryCollection/index'
import { literal } from '@sofie-automation/corelib/dist/lib'
import type { MongoFieldSpecifierOnesStrict } from '@sofie-automation/corelib/dist/mongo'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import type { DBPartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import type { PartId, PartInstanceId, RundownId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import { PartInstances, Parts, RundownPlaylists } from '../../collections/index.js'
import type { LiveQueryHandleSync } from '../../lib/lib.js'
import { equivalentArrays } from '@sofie-automation/shared-lib/dist/lib/lib'
import { logger } from '../../logging.js'
import { ReactiveMongoObserverGroup, type ReactiveMongoObserverGroupHandle } from './observerGroup.js'
import type { ReadonlyDeep } from 'type-fest'

/**
 * The RundownPlaylist properties needed to know which Branding applies to documents which have no
 * PartInstance of their own
 */
export type PlaylistBranding = Pick<DBRundownPlaylist, '_id' | 'currentPartInfo' | 'nextPartInfo' | 'defaultBrandingId'>
export const playlistBrandingFieldSpecifier = literal<MongoFieldSpecifierOnesStrict<PlaylistBranding>>({
	_id: 1,
	currentPartInfo: 1,
	nextPartInfo: 1,
	defaultBrandingId: 1,
})

/** The Branding a PartInstance is played with. Nothing else about the PartInstance is needed */
export type PartInstanceBranding = Pick<DBPartInstance, '_id' | 'brandingId'>
export const partInstanceBrandingFieldSpecifier = literal<MongoFieldSpecifierOnesStrict<PartInstanceBranding>>({
	_id: 1,
	brandingId: 1,
})

/**
 * The portion of a publication's ContentCache needed to resolve the Branding of documents which have no
 * PartInstance of their own
 */
export interface BrandingContentCache {
	RundownPlaylists: InMemoryMongoCollection<PlaylistBranding>
	PartInstances: InMemoryMongoCollection<PartInstanceBranding>
}

export function createBrandingContentCache(): BrandingContentCache {
	return {
		RundownPlaylists: new InMemoryMongoCollection<PlaylistBranding>('rundownPlaylists'),
		PartInstances: new InMemoryMongoCollection<PartInstanceBranding>('partInstances'),
	}
}

/**
 * Observe the documents needed to know which Branding applies to a set of Rundowns.
 * These are heavily projected, so that they only cause an invalidation when the Branding itself changes.
 */
export function createBrandingObservers(
	rundownIds: readonly RundownId[],
	cache: BrandingContentCache
): Array<Promise<LiveQueryHandleSync>> {
	return [
		RundownPlaylists.observeChanges(
			{ rundownIdsInOrder: { $in: rundownIds as RundownId[] } },
			cache.RundownPlaylists.link(),
			{ projection: playlistBrandingFieldSpecifier }
		),
		observeSelectedPartInstancesBranding(cache),
	]
}

/**
 * Observe the PartInstances selected by the RundownPlaylist in the cache, which are the only ones needed to
 * resolve the Branding.
 * These are observed by id rather than by Rundown, as the selected PartInstances may belong to a different
 * Rundown of the Playlist than those being published.
 */
export async function observeSelectedPartInstancesBranding<TPlaylist extends PlaylistBranding>(cache: {
	RundownPlaylists: InMemoryMongoCollection<TPlaylist>
	PartInstances: InMemoryMongoCollection<PartInstanceBranding>
}): Promise<LiveQueryHandleSync> {
	const getSelectedIds = (): PartInstanceId[] => {
		const ids = new Set<PartInstanceId>()
		for (const playlist of cache.RundownPlaylists.findFetch({})) {
			if (playlist.currentPartInfo) ids.add(playlist.currentPartInfo.partInstanceId)
			if (playlist.nextPartInfo) ids.add(playlist.nextPartInfo.partInstanceId)
		}
		return Array.from(ids)
	}

	let observedIds: PartInstanceId[] = []
	let observerGroup: ReactiveMongoObserverGroupHandle | undefined

	// Note: the RundownPlaylist is observed concurrently with this, so this must be listening before the
	// PartInstances observer is started
	const playlistListener = cache.RundownPlaylists.onChange(() => {
		if (observerGroup && !equivalentArrays(getSelectedIds(), observedIds)) observerGroup.restart()
	})

	try {
		observerGroup = await ReactiveMongoObserverGroup('observeSelectedPartInstancesBranding', async () => {
			const ids = getSelectedIds()
			observedIds = ids

			// Note: the documents which are still selected are kept, so that the Branding stays resolvable while
			// restarting. On a Take, the next PartInstance becomes the current one, so it is already here.
			cache.PartInstances.remove({ _id: { $nin: ids } })

			if (ids.length === 0) return []

			return [
				PartInstances.observeChanges({ _id: { $in: ids } }, cache.PartInstances.link(), {
					projection: partInstanceBrandingFieldSpecifier,
				}),
			]
		})
	} catch (e) {
		playlistListener.stop()
		throw e
	}

	// The selection may have changed while the observer was starting
	if (!equivalentArrays(getSelectedIds(), observedIds)) observerGroup.restart()

	return {
		stop: () => {
			playlistListener.stop()
			Promise.resolve(observerGroup?.stop()).catch((e) => {
				logger.error(`Failed to stop the selected PartInstances observer: ${stringifyError(e)}`)
			})
		},
	}
}

/**
 * The RundownIds to resolve the Branding from, for a publication which knows a PartId rather than any
 * RundownIds. A Part never moves between Rundowns, so this can be looked up once rather than observed.
 *
 * Note: this must be resolved before any observer is created, so that a failure here cannot leak one.
 */
export async function getBrandingRundownIdsForPart(partId: PartId): Promise<RundownId[]> {
	const part = (await Parts.findOneAsync(partId, { projection: { _id: 1, rundownId: 1 } })) as
		Pick<DBPart, '_id' | 'rundownId'> | undefined

	return part ? [part.rundownId] : []
}

/**
 * The Branding to display documents with which have no PartInstance of their own, such as Parts, Pieces
 * and AdLibs.
 *
 * This follows the current PartInstance, so that the rest of the Rundown is displayed as it will be played
 * if nothing changes, and falls back to the Branding chosen during ingest before anything has been played.
 */
export function getProjectedBrandingId<TPlaylist extends PlaylistBranding, TPartInstance extends PartInstanceBranding>(
	cache: ReadonlyDeep<{
		RundownPlaylists: InMemoryMongoCollection<TPlaylist>
		PartInstances: InMemoryMongoCollection<TPartInstance>
	}>
): string | null {
	const playlist = cache.RundownPlaylists.findOne({})
	if (!playlist) return null

	for (const partInfo of [playlist.currentPartInfo, playlist.nextPartInfo]) {
		if (!partInfo) continue

		const partInstance = cache.PartInstances.findOne(partInfo.partInstanceId)
		if (partInstance) return partInstance.brandingId ?? null
	}

	return playlist.defaultBrandingId ?? null
}

/**
 * The portion of a publication's State needed to track the Branding the published documents were
 * resolved with
 */
export interface BrandingState {
	/**
	 * The BrandingId the published documents were last resolved with.
	 * `undefined` when nothing has been resolved yet.
	 */
	brandingId?: string | null
}

/**
 * Resolve the BrandingId to display documents with, and report whether it differs from the one the
 * published documents were last resolved with.
 *
 * Any change to the observed RundownPlaylist or PartInstances triggers an invalidation of the Branding,
 * but most of those changes (such as taking the next Part) don't affect the resolved BrandingId. Diffing
 * it here avoids resolving every published document again in those cases.
 */
export function updateProjectedBrandingId<
	TPlaylist extends PlaylistBranding,
	TPartInstance extends PartInstanceBranding,
>(
	state: BrandingState,
	cache: ReadonlyDeep<{
		RundownPlaylists: InMemoryMongoCollection<TPlaylist>
		PartInstances: InMemoryMongoCollection<TPartInstance>
	}>
): { brandingId: string | null; brandingChanged: boolean } {
	const brandingId = getProjectedBrandingId(cache)

	const brandingChanged = state.brandingId !== brandingId
	state.brandingId = brandingId

	return { brandingId, brandingChanged }
}
