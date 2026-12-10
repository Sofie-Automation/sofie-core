import { Logger } from 'winston'
import { CoreHandler } from '../coreHandler.js'
import { PublicationCollection } from '../publicationCollection.js'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import { CustomCollectionName } from '@sofie-automation/corelib/dist/dataModel/Collections'
import { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import _ from 'underscore'
import throttleToNextTick from '@sofie-automation/shared-lib/dist/lib/throttleToNextTick'
import { CollectionHandlers } from '../liveStatusServer.js'
import { PieceInstance } from '@sofie-automation/corelib/dist/dataModel/PieceInstance'
import { RundownPlaylistActivationId } from '@sofie-automation/corelib/dist/dataModel/Ids'

/**
 * Playlist fields needed to scope piece-instances to active playlist context.
 * `currentPartInfo` is not part of the scope: it is here so that each take retries a failed subscription.
 */
const PLAYLIST_KEYS = ['rundownIdsInOrder', 'activationId', 'currentPartInfo'] as const
type Playlist = Pick<DBRundownPlaylist, (typeof PLAYLIST_KEYS)[number]>

/**
 * Publishes piece instances for the active playlist.
 * Scope is derived from the rundown ids and the activation id of the playlist.
 * The publication is not scoped by PartInstance ids, as that list grows with every take,
 * and each change to it would recreate the subscription and refetch every piece instance.
 */
export class PieceInstancesInPlaylistHandler extends PublicationCollection<
	PieceInstance[],
	CorelibPubSub.uiPieceInstances,
	CustomCollectionName.UIPieceInstances
> {
	private _currentRundownIds: Playlist['rundownIdsInOrder'] | undefined
	private _currentActivationId: RundownPlaylistActivationId | undefined

	private _throttledUpdateAndNotify = throttleToNextTick(() => {
		this.updateAndNotify()
	})

	constructor(logger: Logger, coreHandler: CoreHandler) {
		super(CustomCollectionName.UIPieceInstances, CorelibPubSub.uiPieceInstances, logger, coreHandler)
		this._collectionData = []
	}

	init(handlers: CollectionHandlers): void {
		super.init(handlers)
		handlers.playlistHandler.subscribe(this.onPlaylistUpdate, PLAYLIST_KEYS)
	}

	protected changed(): void {
		this._throttledUpdateAndNotify()
	}

	private onPlaylistUpdate = (playlist: Playlist | undefined): void => {
		const prevRundownIds = this._currentRundownIds
		const prevActivationId = this._currentActivationId

		const newActivationId = playlist?.activationId
		if (newActivationId !== prevActivationId) {
			// Ensure no stale piece instances from the previous activation leak through
			this.stopSubscription()
			this.clearAndNotify()
		}

		this._currentRundownIds = playlist?.rundownIdsInOrder
		this._currentActivationId = newActivationId

		// No rundown scope or no active playlist context -> nothing should be published.
		if (!this._currentRundownIds?.length || !this._currentActivationId) {
			this.stopSubscription()
			this.clearAndNotify()
			return
		}

		const sameSubscription =
			(this._subscriptionId !== undefined || this._subscriptionPending) &&
			_.isEqual(prevRundownIds, this._currentRundownIds) &&
			prevActivationId === this._currentActivationId
		if (!sameSubscription) {
			// Subscription arguments changed; recreate the server-side observer with new filters.
			this.setupSubscription(this._currentRundownIds, null, this._currentActivationId, {})
		}
	}

	private updateAndNotify(): void {
		const collection = this.getCollectionOrFail()
		this._collectionData = collection.find(undefined)
		this.notify(this._collectionData)
	}

	private clearAndNotify() {
		this._collectionData = []
		this.notify(this._collectionData)
	}
}
