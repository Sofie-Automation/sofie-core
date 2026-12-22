import type { ReadonlyDeep } from 'type-fest'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import _ from 'underscore'
import type { IngestPartModel } from '../IngestPartModel.js'
import type { AdLibActionId, PieceId, RundownId, SegmentId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { AdLibPiece } from '@sofie-automation/corelib/dist/dataModel/AdLibPiece'
import type { AdLibAction } from '@sofie-automation/corelib/dist/dataModel/AdlibAction'
import type { ExpectedPlayoutItemRundown } from '@sofie-automation/corelib/dist/dataModel/ExpectedPlayoutItem'
import type { Piece } from '@sofie-automation/corelib/dist/dataModel/Piece'
import { ExpectedPackagesStore } from './ExpectedPackagesStore.js'
import {
	addManyToSet,
	diffAndReturnLatestObjects,
	type DocumentChanges,
	getDocumentChanges,
	setValuesAndTrackChanges,
} from './utils.js'
import type { IngestExpectedPackage } from '../IngestExpectedPackage.js'
import type { ExpectedPackageIngestSourcePart } from '@sofie-automation/corelib/dist/dataModel/ExpectedPackages'

export class IngestPartModelImpl implements IngestPartModel {
	readonly partImpl: DBPart
	readonly #pieces: Piece[]
	readonly #adLibPieces: AdLibPiece[]
	readonly #adLibActions: AdLibAction[]
	readonly expectedPackagesStore: ExpectedPackagesStore<ExpectedPackageIngestSourcePart>

	#setPartValue<T extends keyof DBPart>(key: T, newValue: DBPart[T]): void {
		if (newValue === undefined) {
			delete this.partImpl[key]
		} else {
			this.partImpl[key] = newValue
		}

		this.#partHasChanges = true
	}
	#compareAndSetPartValue<T extends keyof DBPart>(
		key: T,
		newValue: DBPart[T],
		alwaysCompare = false,
		deepEqual = false
	): boolean {
		if (!alwaysCompare && this.#partHasChanges) {
			// Fast-path if there are already changes
			this.#setPartValue(key, newValue)
			return true
		}

		const oldValue = this.partImpl[key]

		const areEqual = deepEqual ? _.isEqual(oldValue, newValue) : oldValue === newValue

		if (!areEqual) {
			this.#setPartValue(key, newValue)

			return true
		} else {
			return false
		}
	}

	#piecesWithChanges = new Set<PieceId>()
	#adLibPiecesWithChanges = new Set<PieceId>()
	#adLibActionsWithChanges = new Set<AdLibActionId>()

	#partHasChanges = false
	get partHasChanges(): boolean {
		return this.#partHasChanges
	}

	get part(): ReadonlyDeep<DBPart> {
		return this.partImpl
	}

	get pieces(): ReadonlyDeep<Piece>[] {
		return [...this.#pieces]
	}

	get adLibPieces(): ReadonlyDeep<AdLibPiece>[] {
		return [...this.#adLibPieces]
	}

	get adLibActions(): ReadonlyDeep<AdLibAction>[] {
		return [...this.#adLibActions]
	}

	get expectedPlayoutItems(): ReadonlyDeep<ExpectedPlayoutItemRundown>[] {
		return [...this.expectedPackagesStore.expectedPlayoutItems]
	}
	get expectedPackages(): ReadonlyDeep<IngestExpectedPackage>[] {
		return [...this.expectedPackagesStore.expectedPackages]
	}

	get piecesChanges(): DocumentChanges<Piece> {
		return getDocumentChanges(this.#piecesWithChanges, this.#pieces)
	}
	get adLibPiecesChanges(): DocumentChanges<AdLibPiece> {
		return getDocumentChanges(this.#adLibPiecesWithChanges, this.#adLibPieces)
	}
	get adLibActionsChanges(): DocumentChanges<AdLibAction> {
		return getDocumentChanges(this.#adLibActionsWithChanges, this.#adLibActions)
	}

	hasChanges(): boolean {
		return !!this.checkNoChanges()
	}

	clearChangedFlags(): void {
		this.#partHasChanges = false

		this.#piecesWithChanges.clear()
		this.#adLibPiecesWithChanges.clear()
		this.#adLibActionsWithChanges.clear()

		this.expectedPackagesStore.clearChangedFlags()
	}

	checkNoChanges(): Error | undefined {
		if (this.#partHasChanges) return new Error(`Failed no changes in model assertion, Part has been changed`)

		if (this.expectedPackagesStore.hasChanges)
			return new Error(`Failed no changes in model assertion, ExpectedPackages has been changed`)

		if (this.#piecesWithChanges.size > 0)
			return new Error(`Failed no changes in model assertion, Pieces has been changed`)

		if (this.#adLibPiecesWithChanges.size > 0)
			return new Error(`Failed no changes in model assertion, Pieces has been changed`)

		if (this.#adLibActionsWithChanges.size > 0)
			return new Error(`Failed no changes in model assertion, Pieces has been changed`)

		return undefined
	}

	constructor(
		isBeingCreated: boolean,
		part: DBPart,
		pieces: Piece[],
		adLibPieces: AdLibPiece[],
		adLibActions: AdLibAction[],
		expectedPlayoutItems: ExpectedPlayoutItemRundown[],
		expectedPackages: IngestExpectedPackage<ExpectedPackageIngestSourcePart>[]
	) {
		this.partImpl = part
		this.#pieces = pieces
		this.#adLibPieces = adLibPieces
		this.#adLibActions = adLibActions

		if (isBeingCreated) {
			// This PartModel is being created by an ingest operation, so mark everything as having changed
			this.#partHasChanges = isBeingCreated
			for (const piece of pieces) {
				this.#piecesWithChanges.add(piece._id)
			}
			for (const adLibPiece of adLibPieces) {
				this.#adLibPiecesWithChanges.add(adLibPiece._id)
			}
			for (const adLibAction of adLibActions) {
				this.#adLibActionsWithChanges.add(adLibAction._id)
			}
		}

		this.expectedPackagesStore = new ExpectedPackagesStore(
			isBeingCreated,
			part.rundownId,
			part._id,
			expectedPlayoutItems,
			expectedPackages
		)
	}

	setInvalid(invalid: boolean): void {
		this.#compareAndSetPartValue('invalid', invalid)
	}

	/**
	 * This IngestPartModel replaces an existing one.
	 * Run some comparisons to ensure that the changed flags are set correctly
	 * @param previousModel
	 */
	compareToPreviousModel(previousModel: IngestPartModelImpl): void {
		this.expectedPackagesStore.compareToPreviousData(previousModel.expectedPackagesStore)

		if (
			this.#partHasChanges ||
			previousModel.#partHasChanges ||
			!_.isEqual(this.partImpl, previousModel.partImpl)
		) {
			this.#partHasChanges = true
		}

		// Anything already marked as changed should still be marked as changed
		addManyToSet(this.#piecesWithChanges, previousModel.#piecesWithChanges)
		addManyToSet(this.#adLibPiecesWithChanges, previousModel.#adLibPiecesWithChanges)
		addManyToSet(this.#adLibActionsWithChanges, previousModel.#adLibActionsWithChanges)

		// Diff the objects, but don't update the stored copies
		diffAndReturnLatestObjects(this.#piecesWithChanges, previousModel.#pieces, this.#pieces)
		diffAndReturnLatestObjects(this.#adLibPiecesWithChanges, previousModel.#adLibPieces, this.#adLibPieces)
		diffAndReturnLatestObjects(this.#adLibActionsWithChanges, previousModel.#adLibActions, this.#adLibActions)
	}

	/**
	 * Internal Method. This must only be called by the parent IngestSegment when its owners change
	 * @param segmentId Id of the owning parent
	 */
	setOwnerIds(rundownId: RundownId, segmentId: SegmentId): void {
		this.#compareAndSetPartValue('segmentId', segmentId)
		this.#compareAndSetPartValue('rundownId', rundownId)

		this.expectedPackagesStore.setOwnerIds(rundownId, this.part._id, (pkgSource) => {
			if (pkgSource.partId !== this.part._id || pkgSource.segmentId !== segmentId) {
				pkgSource.partId = this.part._id
				pkgSource.segmentId = segmentId
				return true
			}
			return false
		})

		setValuesAndTrackChanges(this.#piecesWithChanges, this.#pieces, {
			startRundownId: rundownId,
			startSegmentId: segmentId,
			startPartId: this.part._id,
		})
		setValuesAndTrackChanges(this.#adLibPiecesWithChanges, this.#adLibPieces, {
			rundownId,
			partId: this.part._id,
		})
		setValuesAndTrackChanges(this.#adLibActionsWithChanges, this.#adLibActions, {
			rundownId,
			partId: this.part._id,
		})
	}

	setExpectedPlayoutItems(expectedPlayoutItems: ExpectedPlayoutItemRundown[]): void {
		this.expectedPackagesStore.setExpectedPlayoutItems(expectedPlayoutItems)
	}
}
