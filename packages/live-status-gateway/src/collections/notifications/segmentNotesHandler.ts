import { CustomCollectionName } from '@sofie-automation/corelib/dist/dataModel/Collections'
import type { RundownPlaylistId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { UISegmentNote } from '@sofie-automation/corelib/dist/dataModel/Notes'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import throttleToNextTick from '@sofie-automation/shared-lib/dist/lib/throttleToNextTick'
import type { PickKeys } from '@sofie-automation/shared-lib/dist/lib/types'
import type { Logger } from 'winston'
import type { CoreHandler } from '../../coreHandler.js'
import type { CollectionHandlers } from '../../liveStatusServer.js'
import { PublicationCollection } from '../../publicationCollection.js'

const PLAYLIST_KEYS = ['_id'] as const
type Playlist = PickKeys<DBRundownPlaylist, typeof PLAYLIST_KEYS>

/**
 * Handler: the resolved notes for the Segments in the active playlist (uiSegmentNotes)
 */
export class SegmentNotesHandler extends PublicationCollection<
	UISegmentNote[],
	CorelibPubSub.uiSegmentNotes,
	CustomCollectionName.UISegmentNotes
> {
	private _currentPlaylistId: RundownPlaylistId | undefined

	private _throttledUpdateAndNotify = throttleToNextTick(() => {
		this.updateAndNotify()
	})

	constructor(logger: Logger, coreHandler: CoreHandler) {
		super(CustomCollectionName.UISegmentNotes, CorelibPubSub.uiSegmentNotes, logger, coreHandler)
	}

	init(handlers: CollectionHandlers): void {
		super.init(handlers)

		handlers.playlistHandler.subscribe(this.onPlaylistUpdated, PLAYLIST_KEYS)
	}

	protected changed(): void {
		this._throttledUpdateAndNotify()
	}

	private updateCollectionData() {
		const collection = this.getCollectionOrFail()
		// A subscription for a previous playlist may still be active
		this._collectionData = this._currentPlaylistId ? collection.find({ playlistId: this._currentPlaylistId }) : []
	}

	private clearCollectionData() {
		this._collectionData = []
	}

	onPlaylistUpdated = (playlist: Playlist | undefined): void => {
		this.logUpdateReceived('playlist', `rundownPlaylistId ${playlist?._id}`)
		const prevPlaylistId = this._currentPlaylistId
		this._currentPlaylistId = playlist?._id

		if (this._currentPlaylistId) {
			if (prevPlaylistId !== this._currentPlaylistId) {
				this.stopSubscription()
				this.clearAndNotify()
				this.setupSubscription(this._currentPlaylistId)
			}
		} else {
			this.stopSubscription()
			this.clearAndNotify()
		}
	}

	private clearAndNotify() {
		this.clearCollectionData()
		this.notify(this._collectionData)
	}

	private updateAndNotify() {
		this.updateCollectionData()
		this.notify(this._collectionData)
	}
}
