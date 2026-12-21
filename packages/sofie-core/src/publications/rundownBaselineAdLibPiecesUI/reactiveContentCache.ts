import { type BrandingContentCache, createBrandingContentCache } from '../lib/branding.js'
import { InMemoryMongoCollection } from '@sofie-automation/corelib/dist/memoryCollection/index'
import { literal } from '@sofie-automation/corelib/dist/lib'
import type { MongoFieldSpecifierZeroes } from '@sofie-automation/corelib/dist/mongo'
import type { RundownBaselineAdLibItem } from '@sofie-automation/corelib/dist/dataModel/RundownBaselineAdLibPiece'

export type RundownBaselineAdLibItemOmitedFields = 'privateData' | 'timelineObjectsString'
export const rundownBaselineAdLibPieceFieldSpecifier = literal<MongoFieldSpecifierZeroes<RundownBaselineAdLibItem>>({
	privateData: 0,
	timelineObjectsString: 0,
})

export interface ContentCache extends BrandingContentCache {
	RundownBaselineAdLibPieces: InMemoryMongoCollection<
		Omit<RundownBaselineAdLibItem, RundownBaselineAdLibItemOmitedFields>
	>
}

export function createReactiveContentCache(): ContentCache {
	const cache: ContentCache = {
		...createBrandingContentCache(),
		RundownBaselineAdLibPieces: new InMemoryMongoCollection<
			Omit<RundownBaselineAdLibItem, RundownBaselineAdLibItemOmitedFields>
		>('rundownBaselineAdLibPieces'),
	}

	return cache
}
