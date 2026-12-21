import { type BrandingContentCache, createBrandingContentCache } from '../lib/branding.js'
import { InMemoryMongoCollection } from '@sofie-automation/corelib/dist/memoryCollection/index'
import { literal } from '@sofie-automation/corelib/dist/lib'
import type { MongoFieldSpecifierZeroes } from '@sofie-automation/corelib/dist/mongo'
import type { RundownBaselineAdLibAction } from '@sofie-automation/corelib/dist/dataModel/RundownBaselineAdLibAction'

export type RundownBaselineAdLibActionOmitedFields = 'privateData'
export const rundownBaselineAdLibActionFieldSpecifier = literal<MongoFieldSpecifierZeroes<RundownBaselineAdLibAction>>({
	privateData: 0,
})

export interface ContentCache extends BrandingContentCache {
	RundownBaselineAdLibActions: InMemoryMongoCollection<
		Omit<RundownBaselineAdLibAction, RundownBaselineAdLibActionOmitedFields>
	>
}

export function createReactiveContentCache(): ContentCache {
	const cache: ContentCache = {
		...createBrandingContentCache(),
		RundownBaselineAdLibActions: new InMemoryMongoCollection<
			Omit<RundownBaselineAdLibAction, RundownBaselineAdLibActionOmitedFields>
		>('rundownBaselineAdLibActions'),
	}

	return cache
}
