import type {
	PartInstanceId,
	RundownId,
	RundownPlaylistActivationId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { PieceInstance } from '@sofie-automation/corelib/dist/dataModel/PieceInstance'
import type { DBPartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import type { MongoQuery } from '@sofie-automation/corelib/dist/mongo'
import type { ReadonlyDeep } from 'type-fest'
import { logger } from '../../logging.js'
import {
	type ContentCache,
	partInstanceBrandingFieldSpecifier,
	pieceInstanceFieldSpecifier,
	pieceInstanceSimpleFieldSpecifier,
} from './reactiveContentCache.js'
import { PartInstances, PieceInstances } from '../../collections/index.js'
import { waitForAllObserversReady } from '../lib/lib.js'
import type { LiveQueryHandleSync } from '../../lib/lib.js'

export interface UIPieceInstancesArgs {
	readonly rundownIds: RundownId[]
	/** PartInstanceIds to limit the result to, or null for all */
	readonly partInstanceIds: PartInstanceId[] | null
	/** RundownPlaylistActivationId to limit the result to, or null for any */
	readonly playlistActivationId: RundownPlaylistActivationId | null
	/** Only include PieceInstances which are playing as an adlib, or with tags */
	readonly onlyPlayingAdlibsOrWithTags: boolean
	/** Omit any timing information from the PieceInstances, to reduce data churn */
	readonly omitTimings: boolean
}

function createPieceInstancesSelector(args: ReadonlyDeep<UIPieceInstancesArgs>): MongoQuery<PieceInstance> {
	const selector: MongoQuery<PieceInstance> = {
		rundownId: { $in: args.rundownIds },

		// Enforce only not-reset
		reset: { $ne: true },
	}
	if (args.partInstanceIds) selector.partInstanceId = { $in: args.partInstanceIds }
	if (args.playlistActivationId) selector.playlistActivationId = args.playlistActivationId

	if (args.onlyPlayingAdlibsOrWithTags) {
		selector.plannedStartedPlayback = {
			$exists: true,
		}
		selector.$and = [
			{
				$or: [
					{
						adLibSourceId: {
							$exists: true,
						},
					},
					{
						'piece.tags': {
							$exists: true,
						},
					},
				],
			},
			{
				$or: [
					{
						plannedStoppedPlayback: {
							$eq: 0,
						},
					},
					{
						plannedStoppedPlayback: {
							$exists: false,
						},
					},
				],
			},
		]
	}

	return selector
}

function createPartInstancesSelector(args: ReadonlyDeep<UIPieceInstancesArgs>): MongoQuery<DBPartInstance> {
	const selector: MongoQuery<DBPartInstance> = {
		rundownId: { $in: args.rundownIds },
		reset: { $ne: true },
	}
	if (args.partInstanceIds) selector._id = { $in: args.partInstanceIds }
	if (args.playlistActivationId) selector.playlistActivationId = args.playlistActivationId

	return selector
}

export class RundownContentObserver {
	readonly #cache: ContentCache
	readonly #observers: LiveQueryHandleSync[]

	private constructor(cache: ContentCache, observers: LiveQueryHandleSync[]) {
		this.#cache = cache

		this.#observers = observers
	}

	static async create(
		args: ReadonlyDeep<UIPieceInstancesArgs>,
		cache: ContentCache
	): Promise<RundownContentObserver> {
		logger.silly(`Creating RundownContentObserver for rundowns "${args.rundownIds.join(',')}"`)

		const observers = await waitForAllObserversReady([
			PieceInstances.observeChanges(createPieceInstancesSelector(args), cache.PieceInstances.link(), {
				projection: args.omitTimings ? pieceInstanceSimpleFieldSpecifier : pieceInstanceFieldSpecifier,
			}),
			// Only the Branding is needed from these, to know how to resolve the PieceInstances
			PartInstances.observeChanges(createPartInstancesSelector(args), cache.PartInstances.link(), {
				projection: partInstanceBrandingFieldSpecifier,
			}),
		])

		return new RundownContentObserver(cache, observers)
	}

	public get cache(): ContentCache {
		return this.#cache
	}

	public dispose = (): void => {
		this.#observers.forEach((observer) => observer.stop())
	}
}
