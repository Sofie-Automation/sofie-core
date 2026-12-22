import type {
	RundownId,
	RundownPlaylistActivationId,
	RundownPlaylistId,
	ShowStyleBaseId,
	StudioId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import { literal } from '@sofie-automation/corelib/dist/lib'
import type { MongoFieldSpecifierOnesStrict } from '@sofie-automation/corelib/dist/mongo'
import EventEmitter from 'events'
import _ from 'underscore'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import type { DBRundown } from '@sofie-automation/corelib/dist/dataModel/Rundown'
import type { DBShowStyleBase } from '@sofie-automation/corelib/dist/dataModel/ShowStyleBase'
import { logger } from '../../logging.js'
import { observerChain } from '../../publications/lib/observerChain.js'
import type { ContentCache } from './reactiveContentCache.js'
import type { ContentCache as PieceInstancesContentCache } from './reactiveContentCacheForPieceInstances.js'
import { RundownContentObserver } from './RundownContentObserver.js'
import { RundownsObserver } from './RundownsObserver.js'
import { RundownPlaylists, Rundowns, ShowStyleBases } from '../../collections/index.js'
import { PromiseDebounce } from '../../publications/lib/PromiseDebounce.js'
import { PieceInstancesObserver } from './PieceInstancesObserver.js'
import type { MinimalMongoCursor } from '../../collections/collection.js'
import type { LiveQueryHandleSync } from '../../lib/lib.js'

type RundownContentChangeHandler = (showStyleBaseId: ShowStyleBaseId, cache: ContentCache) => () => void
type PieceInstancesChangeHandler = (showStyleBaseId: ShowStyleBaseId, cache: PieceInstancesContentCache) => () => void

const REACTIVITY_DEBOUNCE = 20

type RundownPlaylistFields = '_id' | 'nextPartInfo' | 'currentPartInfo' | 'activationId' | 'rehearsal' | 'studioId'
const rundownPlaylistFieldSpecifier = literal<
	MongoFieldSpecifierOnesStrict<Pick<DBRundownPlaylist, RundownPlaylistFields>>
>({
	_id: 1,
	activationId: 1,
	currentPartInfo: 1,
	nextPartInfo: 1,
	rehearsal: 1,
	studioId: 1,
})

type RundownFields = '_id' | 'showStyleBaseId'
const rundownFieldSpecifier = literal<MongoFieldSpecifierOnesStrict<Pick<DBRundown, RundownFields>>>({
	_id: 1,
	showStyleBaseId: 1,
})

type ShowStyleBaseFields = '_id' | 'sourceLayersWithOverrides' | 'outputLayersWithOverrides' | 'hotkeyLegend'
const showStyleBaseFieldSpecifier = literal<MongoFieldSpecifierOnesStrict<Pick<DBShowStyleBase, ShowStyleBaseFields>>>({
	_id: 1,
	sourceLayersWithOverrides: 1,
	outputLayersWithOverrides: 1,
	hotkeyLegend: 1,
})

interface StudioObserverProps {
	activePlaylistId: RundownPlaylistId
	activationId: RundownPlaylistActivationId
	currentRundownId: RundownId
}

export class StudioObserver extends EventEmitter {
	#playlistInStudioLiveQuery: LiveQueryHandleSync
	#showStyleOfRundownLiveQuery: LiveQueryHandleSync | undefined
	#rundownsLiveQuery: LiveQueryHandleSync | undefined
	#pieceInstancesLiveQuery: LiveQueryHandleSync | undefined

	showStyleBaseId: ShowStyleBaseId | undefined

	currentProps: StudioObserverProps | undefined = undefined
	nextProps: StudioObserverProps | undefined = undefined

	#rundownContentChanged: RundownContentChangeHandler
	#pieceInstancesChanged: PieceInstancesChangeHandler

	#disposed = false

	constructor(
		studioId: StudioId,
		onRundownContentChanged: RundownContentChangeHandler,
		pieceInstancesChanged: PieceInstancesChangeHandler
	) {
		super()
		this.#rundownContentChanged = onRundownContentChanged
		this.#pieceInstancesChanged = pieceInstancesChanged
		this.#playlistInStudioLiveQuery = observerChain()
			.next(
				'activePlaylist',
				async () =>
					RundownPlaylists.findWithCursor(
						{
							studioId: studioId,
							activationId: { $exists: true },
						},
						{
							projection: rundownPlaylistFieldSpecifier,
						}
					) as Promise<MinimalMongoCursor<Pick<DBRundownPlaylist, RundownPlaylistFields>>>
			)
			.end(this.updatePlaylistInStudio)
	}

	private updatePlaylistInStudio = _.debounce(
		(
			state: {
				activePlaylist: Pick<DBRundownPlaylist, RundownPlaylistFields>
			} | null
		): void => {
			if (this.#disposed) return

			const activePlaylistId = state?.activePlaylist?._id
			const activationId = state?.activePlaylist?.activationId
			const currentRundownId =
				state?.activePlaylist?.currentPartInfo?.rundownId ?? state?.activePlaylist?.nextPartInfo?.rundownId

			if (!activePlaylistId || !activationId || !currentRundownId) {
				this.#showStyleOfRundownLiveQuery?.stop()
				this.currentProps = undefined
				return
			}

			if (
				currentRundownId === this.currentProps?.currentRundownId &&
				activePlaylistId === this.currentProps?.activePlaylistId &&
				activationId === this.currentProps?.activationId
			)
				return

			this.#showStyleOfRundownLiveQuery?.stop()
			this.#showStyleOfRundownLiveQuery = undefined

			this.nextProps = {
				activePlaylistId,
				activationId,
				currentRundownId,
			}

			this.#showStyleOfRundownLiveQuery = this.setupShowStyleOfRundownObserver(currentRundownId)
		},
		REACTIVITY_DEBOUNCE
	)

	private setupShowStyleOfRundownObserver = (rundownId: RundownId): LiveQueryHandleSync => {
		return observerChain()
			.next(
				'currentRundown',
				async () =>
					Rundowns.findWithCursor(
						{ _id: rundownId },
						{ projection: rundownFieldSpecifier, limit: 1 }
					) as Promise<MinimalMongoCursor<Pick<DBRundown, RundownFields>>>
			)
			.next('showStyleBase', async (chain) =>
				chain.currentRundown
					? (ShowStyleBases.findWithCursor(
							{ _id: chain.currentRundown.showStyleBaseId },
							{
								projection: showStyleBaseFieldSpecifier,
								limit: 1,
							}
						) as Promise<MinimalMongoCursor<Pick<DBShowStyleBase, ShowStyleBaseFields>>>)
					: null
			)
			.end(this.updateShowStyle.call)
	}

	private readonly updateShowStyle = new PromiseDebounce<
		void,
		[
			{
				currentRundown: Pick<DBRundown, RundownFields>
				showStyleBase: Pick<DBShowStyleBase, ShowStyleBaseFields>
			} | null,
		]
	>(async (state): Promise<void> => {
		if (this.#disposed) return

		const showStyleBaseId = state?.showStyleBase._id

		if (showStyleBaseId === undefined || !this.nextProps?.activePlaylistId || !this.nextProps?.activationId) {
			this.currentProps = undefined
			this.#rundownsLiveQuery?.stop()
			this.#rundownsLiveQuery = undefined
			this.showStyleBaseId = showStyleBaseId

			this.#pieceInstancesLiveQuery?.stop()
			this.#pieceInstancesLiveQuery = undefined
			return
		}

		if (
			showStyleBaseId === this.showStyleBaseId &&
			this.nextProps?.activationId === this.currentProps?.activationId &&
			this.nextProps?.activePlaylistId === this.currentProps?.activePlaylistId &&
			this.nextProps?.currentRundownId === this.currentProps?.currentRundownId
		)
			return

		this.#rundownsLiveQuery?.stop()
		this.#rundownsLiveQuery = undefined

		this.#pieceInstancesLiveQuery?.stop()
		this.#pieceInstancesLiveQuery = undefined

		this.showStyleBaseId = showStyleBaseId

		this.currentProps = this.nextProps
		this.nextProps = undefined

		const { activePlaylistId, activationId } = this.currentProps
		const rundownContentChanged = this.#rundownContentChanged
		const pieceInstancesChanged = this.#pieceInstancesChanged

		this.showStyleBaseId = showStyleBaseId

		this.#rundownsLiveQuery = await RundownsObserver.create(activePlaylistId, async (rundownIds) => {
			logger.silly(`Creating new RundownContentObserver`)

			const obs1 = await RundownContentObserver.create(activePlaylistId, showStyleBaseId, rundownIds, (cache) => {
				return rundownContentChanged(showStyleBaseId, cache)
			})

			return () => {
				obs1.stop()
			}
		})

		this.#pieceInstancesLiveQuery = await PieceInstancesObserver.create(activationId, showStyleBaseId, (cache) => {
			const cleanupChanges = pieceInstancesChanged(showStyleBaseId, cache)

			return () => cleanupChanges?.()
		})

		if (this.#disposed) {
			// If we were disposed of while waiting for the observer to be created, stop it immediately
			this.#rundownsLiveQuery.stop()
			this.#pieceInstancesLiveQuery.stop()
		}
	}, REACTIVITY_DEBOUNCE)

	public stop = (): void => {
		this.#disposed = true

		this.updateShowStyle.cancelWaiting()
		this.#playlistInStudioLiveQuery.stop()
		this.updatePlaylistInStudio.cancel()
		this.#rundownsLiveQuery?.stop()
		this.#pieceInstancesLiveQuery?.stop()
	}
}
