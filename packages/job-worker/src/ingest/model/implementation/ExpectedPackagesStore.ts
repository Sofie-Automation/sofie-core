import type { ExpectedPlayoutItemRundown } from '@sofie-automation/corelib/dist/dataModel/ExpectedPlayoutItem'
import type { ExpectedPlayoutItemId, PartId, RundownId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { ReadonlyDeep } from 'type-fest'
import {
	diffAndReturnLatestObjects,
	type DocumentChanges,
	getDocumentChanges,
	setValuesAndTrackChanges,
} from './utils.js'
import type { IngestExpectedPackage } from '../IngestExpectedPackage.js'
import type { ExpectedPackageDBType } from '@sofie-automation/corelib/dist/dataModel/ExpectedPackages'
import { clone, deleteAllUndefinedProperties } from '@sofie-automation/corelib/dist/lib'
import _ from 'underscore'

export class ExpectedPackagesStore<TPackageSource extends { fromPieceType: ExpectedPackageDBType }> {
	#expectedPlayoutItems: ExpectedPlayoutItemRundown[]
	#expectedPackages: IngestExpectedPackage<TPackageSource>[]

	#expectedPlayoutItemsWithChanges = new Set<ExpectedPlayoutItemId>()
	#expectedPackagesHasChanges = false

	get expectedPlayoutItems(): ReadonlyDeep<ExpectedPlayoutItemRundown[]> {
		return this.#expectedPlayoutItems
	}
	get expectedPackages(): ReadonlyDeep<IngestExpectedPackage<TPackageSource>[]> {
		// Typescript is not happy because of the generic
		return this.#expectedPackages as ReadonlyDeep<IngestExpectedPackage<TPackageSource>>[]
	}

	get hasChanges(): boolean {
		return this.#expectedPlayoutItemsWithChanges.size > 0 || this.#expectedPackagesHasChanges
	}

	get expectedPlayoutItemsChanges(): DocumentChanges<ExpectedPlayoutItemRundown> {
		return getDocumentChanges(this.#expectedPlayoutItemsWithChanges, this.#expectedPlayoutItems)
	}

	clearChangedFlags(): void {
		this.#expectedPlayoutItemsWithChanges.clear()
		this.#expectedPackagesHasChanges = false
	}

	#rundownId: RundownId
	#partId: PartId | undefined

	constructor(
		isBeingCreated: boolean,
		rundownId: RundownId,
		partId: PartId | undefined,
		expectedPlayoutItems: ExpectedPlayoutItemRundown[],
		expectedPackages: IngestExpectedPackage<TPackageSource>[]
	) {
		this.#rundownId = rundownId
		this.#partId = partId

		this.#expectedPlayoutItems = expectedPlayoutItems
		this.#expectedPackages = expectedPackages

		if (isBeingCreated) {
			// Everything contained currently is a new document, track the ids as having changed
			for (const expectedPlayoutItem of this.#expectedPlayoutItems) {
				this.#expectedPlayoutItemsWithChanges.add(expectedPlayoutItem._id)
			}
			this.#expectedPackagesHasChanges = true
		}
	}

	setOwnerIds(
		rundownId: RundownId,
		partId: PartId | undefined,
		updatePackageSource: (source: TPackageSource) => boolean
	): void {
		this.#rundownId = rundownId
		this.#partId = partId

		setValuesAndTrackChanges(this.#expectedPlayoutItemsWithChanges, this.#expectedPlayoutItems, {
			rundownId,
			partId,
		})
		for (const expectedPackage of this.#expectedPackages) {
			const mutatorChanged = updatePackageSource(expectedPackage.source)

			// The doc changed, track it as such
			if (mutatorChanged) this.#expectedPackagesHasChanges = true
		}
	}

	compareToPreviousData(oldStore: ExpectedPackagesStore<TPackageSource>): void {
		// Diff the objects, but don't update the stored copies
		diffAndReturnLatestObjects(
			this.#expectedPlayoutItemsWithChanges,
			oldStore.#expectedPlayoutItems,
			this.#expectedPlayoutItems
		)
		// Only flag as changed if the packages actually differ (an unchanged re-ingest regenerates identical ones)
		if (!_.isEqual(this.#expectedPackages, oldStore.#expectedPackages)) {
			this.#expectedPackagesHasChanges = true
		}
	}

	setExpectedPlayoutItems(expectedPlayoutItems: ExpectedPlayoutItemRundown[]): void {
		const newExpectedPlayoutItems: ExpectedPlayoutItemRundown[] = expectedPlayoutItems.map((item) => ({
			...item,
			partId: this.#partId,
			rundownId: this.#rundownId,
		}))

		this.#expectedPlayoutItems = diffAndReturnLatestObjects(
			this.#expectedPlayoutItemsWithChanges,
			this.#expectedPlayoutItems,
			newExpectedPlayoutItems
		)
	}
	setExpectedPackages(expectedPackages: IngestExpectedPackage<TPackageSource>[]): void {
		// Normalize to the database-persisted shape (Mongo drops undefined) before comparing/storing, so
		// that an unchanged re-ingest is not falsely flagged as a change by leftover `key: undefined` props
		const normalizedPackages = expectedPackages.map((pkg) => {
			const cloned = clone(pkg)
			deleteAllUndefinedProperties(cloned)
			return cloned
		})
		// Only flag as changed if the packages actually differ (an unchanged re-ingest regenerates identical ones)
		if (!_.isEqual(this.#expectedPackages, normalizedPackages)) {
			this.#expectedPackagesHasChanges = true
		}
		this.#expectedPackages = normalizedPackages
	}
}
