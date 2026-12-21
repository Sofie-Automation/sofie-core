import { describe, it, expect } from 'vitest'
import { type DBSegment, SegmentOrphanedReason } from '@sofie-automation/corelib/dist/dataModel/Segment'
import { PlayoutSegmentModelImpl } from '../PlayoutSegmentModelImpl.js'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import type { PartId, RundownId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'

describe('PlayoutSegmentModelImpl', () => {
	function createBasicDBSegment(): DBSegment {
		return {
			_id: protectString('abc'),
			rundownId: protectString<RundownId>('rd0'),
			externalId: 'ext1',
			_rank: 1,
			name: 'test segment',
		}
	}

	it('segment getter', async () => {
		const segment = createBasicDBSegment()
		const model = new PlayoutSegmentModelImpl(segment, [])

		expect(model.segment).toBe(segment)
	})

	describe('getPartIds', () => {
		it('no parts', async () => {
			const segment = createBasicDBSegment()
			const model = new PlayoutSegmentModelImpl(segment, [])

			expect(model.getPartIds()).toEqual([])
		})
		it('with parts', async () => {
			const fakePart: DBPart = { _id: protectString<PartId>('part0'), _rank: 1 } as any
			const fakePart2: DBPart = { _id: protectString<PartId>('part1'), _rank: 2 } as any
			const segment = createBasicDBSegment()
			const model = new PlayoutSegmentModelImpl(segment, [fakePart, fakePart2])

			expect(model.getPartIds()).toEqual([fakePart._id, fakePart2._id])
		})
		it('with parts ensuring order', async () => {
			const fakePart: DBPart = { _id: protectString<PartId>('part0'), _rank: 5 } as any
			const fakePart2: DBPart = { _id: protectString<PartId>('part1'), _rank: 2 } as any
			const segment = createBasicDBSegment()
			const model = new PlayoutSegmentModelImpl(segment, [fakePart, fakePart2])

			expect(model.getPartIds()).toEqual([fakePart2._id, fakePart._id])
		})
	})

	describe('getPart', () => {
		it('no parts', async () => {
			const segment = createBasicDBSegment()
			const model = new PlayoutSegmentModelImpl(segment, [])

			expect(model.getPart(protectString<PartId>('missing'))).toBeUndefined()
		})
		it('with other parts', async () => {
			const fakePart: DBPart = { _id: protectString<PartId>('part0'), _rank: 1 } as any
			const fakePart2: DBPart = { _id: protectString<PartId>('part1'), _rank: 2 } as any
			const segment = createBasicDBSegment()
			const model = new PlayoutSegmentModelImpl(segment, [fakePart, fakePart2])

			expect(model.getPart(protectString<PartId>('missing'))).toBeUndefined()
		})
		it('with found part', async () => {
			const fakePart: DBPart = { _id: protectString<PartId>('part0'), _rank: 1 } as any
			const fakePart2: DBPart = { _id: protectString<PartId>('part1'), _rank: 2 } as any
			const segment = createBasicDBSegment()
			const model = new PlayoutSegmentModelImpl(segment, [fakePart, fakePart2])

			expect(model.getPart(fakePart._id)).toBe(fakePart)
		})
		it('matches by _id even when another part has that id as externalId and a lower rank', async () => {
			const byId: DBPart = { _id: protectString<PartId>('part0'), _rank: 5, externalId: 'other' } as any
			const byExternalId: DBPart = { _id: protectString<PartId>('part1'), _rank: 1, externalId: 'part0' } as any
			const segment = createBasicDBSegment()
			const model = new PlayoutSegmentModelImpl(segment, [byId, byExternalId])

			expect(model.getPart(byId._id)).toBe(byId)
			expect(model.getPart(protectString<PartId>('part0'))).toBe(byId)
		})
		it('does not match by externalId', async () => {
			const fakePart: DBPart = { _id: protectString<PartId>('part0'), _rank: 1, externalId: 'ext-part' } as any
			const segment = createBasicDBSegment()
			const model = new PlayoutSegmentModelImpl(segment, [fakePart])

			expect(model.getPart(protectString('ext-part'))).toBeUndefined()
		})
	})

	describe('setAdlibTestingRank', () => {
		it('not AdlibTesting segment', async () => {
			const segment = createBasicDBSegment()
			const originalRank = segment._rank
			const model = new PlayoutSegmentModelImpl(segment, [])

			expect(() => model.setAdlibTestingRank(originalRank + 1)).toThrow(
				/setAdlibTestingRank can only be used on an AdlibTesting segment/
			)
			expect(model.segment._rank).toBe(originalRank)
		})

		it('is AdlibTesting segment', async () => {
			const segment = createBasicDBSegment()
			segment.orphaned = SegmentOrphanedReason.ADLIB_TESTING

			const originalRank = segment._rank
			const model = new PlayoutSegmentModelImpl(segment, [])

			// Set should report change
			expect(model.setAdlibTestingRank(originalRank + 1)).toBeTruthy()
			expect(model.segment._rank).toBe(originalRank + 1)

			// Set again should report no change
			expect(model.setAdlibTestingRank(originalRank + 1)).toBeFalsy()
			expect(model.segment._rank).toBe(originalRank + 1)
		})

		it('not orphaned segment', async () => {
			const segment = createBasicDBSegment()
			segment.orphaned = SegmentOrphanedReason.DELETED

			const originalRank = segment._rank
			const model = new PlayoutSegmentModelImpl(segment, [])

			expect(() => model.setAdlibTestingRank(originalRank + 1)).toThrow(
				/setAdlibTestingRank can only be used on an AdlibTesting segment/
			)
			expect(model.segment._rank).toBe(originalRank)
		})
	})
})
