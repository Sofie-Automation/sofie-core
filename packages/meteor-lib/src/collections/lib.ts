import type { MongoFieldSpecifier, SortSpecifier } from '@sofie-automation/corelib/dist/mongo.js'
import type { ProtectedString } from '@sofie-automation/corelib/dist/protectedString.js'

export interface UpdateOptions {
	/** True to modify all matching documents; false to only modify one of the matching documents (the default). */
	multi?: boolean
	/** True to insert a document if no matching documents are found. */
	upsert?: boolean
	/**
	 * Used in combination with MongoDB [filtered positional operator](https://docs.mongodb.com/manual/reference/operator/update/positional-filtered/) to specify which elements to
	 * modify in an array field.
	 */
	arrayFilters?: { [identifier: string]: any }[]
}
export interface UpsertOptions {
	/** True to modify all matching documents; false to only modify one of the matching documents (the default). */
	multi?: boolean
}

type IndexDirection = -1 | 1 | '2d' | '2dsphere' | 'text' | 'geoHaystack' | 'hashed'

/** keyof every member of a union, rather than only the keys common to all members */
type KeysOfUnion<T> = T extends unknown ? keyof T : never
/** The type of `K` in whichever members of the union `T` have it */
type ValueOfUnion<T, K extends PropertyKey> = T extends unknown ? (K extends keyof T ? T[K] : never) : never

type IndexSpecifierValue<V> =
	NonNullable<V> extends ProtectedString<any>
		? IndexDirection
		: NonNullable<V> extends Array<infer TElement>
			? IndexSpecifierValue<TElement>
			: NonNullable<V> extends object
				? IndexSpecifier<NonNullable<V>> | IndexDirection
				: IndexDirection

/**
 * Keys of a MongoDB index.
 * Fields of embedded documents are written as nested objects (`{ relatedTo: { studioId: 1 } }`) rather than
 * dotted paths (`{ 'relatedTo.studioId': 1 }`) so that they are type checked against the document.
 * Use {@link flattenIndexSpecifier} to convert to the form MongoDB expects.
 */
export type IndexSpecifier<T> = {
	[K in KeysOfUnion<T>]?: IndexSpecifierValue<ValueOfUnion<T, K>>
}

/**
 * Convert an {@link IndexSpecifier} into the dotted path form MongoDB expects.
 * Key order is preserved, as it is significant for compound indexes.
 */
export function flattenIndexSpecifier<T>(index: IndexSpecifier<T>): Record<string, IndexDirection> {
	const flattened: Record<string, IndexDirection> = {}

	const flatten = (prefix: string, obj: Record<string, unknown>) => {
		for (const [key, value] of Object.entries<unknown>(obj)) {
			const fullKey = prefix ? `${prefix}.${key}` : key

			if (typeof value === 'object' && value !== null) {
				flatten(fullKey, value as Record<string, unknown>)
			} else {
				flattened[fullKey] = value as IndexDirection
			}
		}
	}
	flatten('', index as Record<string, unknown>)

	return flattened
}

export interface MongoLiveQueryHandle {
	stop(): void
}

export interface FindOneOptions<TRawDoc> {
	/** Sort order (default: natural order) */
	sort?: SortSpecifier<TRawDoc>
	/** Number of results to skip at the beginning */
	skip?: number
	/** @deprecated Dictionary of fields to return or exclude. Use `projection` instead. (still used by the client minimongo) */
	fields?: MongoFieldSpecifier<TRawDoc>
	/** Dictionary of fields to return or exclude. */
	projection?: MongoFieldSpecifier<TRawDoc>
}
export interface FindOptions<DBInterface> extends FindOneOptions<DBInterface> {
	/** Maximum number of results to return */
	limit?: number
}

export type FieldNames<DBInterface> = (keyof DBInterface)[]
