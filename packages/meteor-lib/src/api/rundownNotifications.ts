import type { BucketAdLibActionId, BucketAdLibId, BucketId } from '@sofie-automation/corelib/dist/dataModel/Ids.js'
import type { ProtectedString } from '@sofie-automation/corelib/dist/protectedString.js'
import type { ITranslatableMessage } from '@sofie-automation/corelib/dist/TranslatableMessage.js'
import type { PieceContentStatusObj } from '@sofie-automation/corelib/dist/dataModel/PieceContentStatus.js'

export type UIBucketContentStatusId = ProtectedString<'UIBucketContentStatus'>
export interface UIBucketContentStatus {
	_id: UIBucketContentStatusId

	bucketId: BucketId
	docId: BucketAdLibActionId | BucketAdLibId

	name: string | ITranslatableMessage

	status: PieceContentStatusObj
}
