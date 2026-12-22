import type { Logger } from 'winston'
import type { CoreHandler } from '../coreHandler.js'
import { PublicationCollection } from '../publicationCollection.js'
import { CollectionName } from '@sofie-automation/corelib/dist/dataModel/Collections'
import type { BucketAdLibAction } from '@sofie-automation/corelib/dist/dataModel/BucketAdLibAction'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import type { CollectionHandlers } from '../liveStatusServer.js'

export class BucketAdLibActionsHandler extends PublicationCollection<
	BucketAdLibAction[],
	CorelibPubSub.bucketAdLibActions,
	CollectionName.BucketAdLibActions
> {
	constructor(logger: Logger, coreHandler: CoreHandler) {
		super(CollectionName.BucketAdLibActions, CorelibPubSub.bucketAdLibActions, logger, coreHandler)
	}

	changed(): void {
		const collection = this.getCollectionOrFail()
		this._collectionData = collection.find(undefined)
		this.notify(this._collectionData)
	}

	init(handlers: CollectionHandlers): void {
		super.init(handlers)
		this.setupSubscription(this._studioId, null, []) // This only matches adLibs avilable to all variants
	}
}
