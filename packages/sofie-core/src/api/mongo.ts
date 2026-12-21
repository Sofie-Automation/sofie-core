import { MethodContextAPI } from './methodContext.js'
import type { MongoAPI } from '@sofie-automation/meteor-lib/dist/api/mongo'
import type { CollectionName } from '@sofie-automation/corelib/dist/dataModel/Collections'
import type { ProtectedString } from '@sofie-automation/corelib/dist/protectedString'
import { logger } from '../logging.js'
import { collectionsAllowDenyCache } from '../collections/collection.js'
import { Collections } from '../collections/lib.js'
import { checkHasOneOfPermissions, parseConnectionPermissions } from '../security/auth.js'
import { triggerWriteAccess } from '../security/securityVerify.js'
import { SofieError } from '@sofie-automation/corelib/dist/error'

const hasOwn = Object.prototype.hasOwnProperty
const ALLOWED_UPDATE_OPERATIONS = {
	$inc: 1,
	$set: 1,
	$unset: 1,
	$addToSet: 1,
	$pop: 1,
	$pullAll: 1,
	$pull: 1,
	$pushAll: 1,
	$push: 1,
	$bit: 1,
}

export class MongoAPIClass extends MethodContextAPI implements MongoAPI {
	// eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types
	async insertDocument(collectionName: CollectionName, _newDocument: any): Promise<ProtectedString<any>> {
		triggerWriteAccess()

		logger.error(`MongoAPI.insertDocument for "${collectionName}"`)
		throw new SofieError(500, 'Not supported')
	}

	// eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types
	async updateDocument(collectionName: CollectionName, selector: any, modifier: any, _options: any): Promise<number> {
		triggerWriteAccess()

		if (!this.connection) throw new SofieError(403, 'Only supported from the client')

		const validator = collectionsAllowDenyCache.get(collectionName)
		if (!validator) throw new SofieError(403, `Not allowed to update collection: "${collectionName}`)

		const collection = Collections.get(collectionName)
		if (!collection) throw new SofieError(403, `Unknown collection: "${collectionName}`)

		const permissions = parseConnectionPermissions(this.connection)
		if (!checkHasOneOfPermissions(permissions, collectionName, ...validator.requiredPermissions))
			throw new SofieError(403, `Not allowed to update collection: "${collectionName}"`)

		let documentId: string | null = null
		if (typeof selector === 'string') {
			documentId = selector
		} else if (selector && typeof selector === 'object') {
			documentId = selector._id
		}
		if (!documentId || typeof documentId !== 'string') {
			throw new SofieError(403, `Update operations can only do so by id: "${collectionName}"`)
		}

		const mutatorKeys = Object.keys(modifier)
		if (mutatorKeys.length === 0) {
			throw new SofieError(403, 'Update modifier is not valid.')
		}

		// compute modified fields
		const modifiedFields = new Set<string>()
		mutatorKeys.forEach((op) => {
			const params = modifier[op]
			if (op.charAt(0) !== '$') {
				throw new SofieError(403, 'Update modifier is not valid.')
			} else if (!hasOwn.call(ALLOWED_UPDATE_OPERATIONS, op)) {
				throw new SofieError(403, `Access denied. Operator ${op} not allowed in a restricted collection.`)
			} else {
				Object.keys(params).forEach((field) => {
					// treat dotted fields as if they are replacing their
					// top-level part
					if (field.indexOf('.') !== -1) field = field.substring(0, field.indexOf('.'))

					// record the field we are trying to change
					modifiedFields.add(field)
				})
			}
		})

		const currentDocument = await collection.findOneAsync(selector)
		if (!currentDocument) throw new SofieError(404, `Document not found`)

		// Perform check
		const isAllowed = await validator.update(permissions, currentDocument, Array.from(modifiedFields), modifier)
		if (!isAllowed) throw new SofieError(403, `Not allowed to update collection: "${collectionName}"`)

		// Perform update
		return collection.mutableCollection.updateAsync(currentDocument._id, modifier)
	}

	// eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types
	async removeDocument(collectionName: CollectionName, _selector: any): Promise<any> {
		triggerWriteAccess()

		logger.error(`MongoAPI.insertDocument for "${collectionName}"`)
		throw new SofieError(500, 'Not supported')
	}
}
