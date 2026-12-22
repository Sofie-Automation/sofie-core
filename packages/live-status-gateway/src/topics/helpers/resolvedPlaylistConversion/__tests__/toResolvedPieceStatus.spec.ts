import { describe, it, expect } from 'vitest'
import { toResolvedPieceStatus } from '../pieces/toResolvedPieceStatus.js'
import { makePieceInstance } from './resolvedPlaylistConversionTestUtils.js'

describe('toResolvedPieceStatus', () => {
	it('maps rendered timings and basic fields', () => {
		const pieceExtended = {
			renderedInPoint: 345,
			renderedDuration: 678,
			instance: makePieceInstance('inst0'),
		} as any

		const result = toResolvedPieceStatus(pieceExtended)
		expect(result).toMatchObject({
			id: 'piece_inst0',
			instanceId: 'inst0',
			createdByAdLib: true,
			externalId: 'ext_piece_inst0',
			name: 'Piece inst0',
			priority: 9,
			sourceLayerId: 'sl1',
			outputLayerId: 'ol1',
			invalid: false,
			tags: ['tag1'],
			timing: {
				startMs: 345,
				durationMs: 678,
				prerollMs: undefined,
			},
			abSessions: [{ poolName: 'poolA', sessionName: 'sessionA', playerId: 'playerA' }],
		})
	})

	it('falls back to computed duration from userDuration or resolvedEndCap', () => {
		const pieceWithUserDuration = {
			instance: {
				...makePieceInstance('inst1'),
				userDuration: { endRelativeToPart: 500 },
			},
		} as any
		const first = toResolvedPieceStatus(pieceWithUserDuration)
		expect(first.timing.startMs).toBe(100)
		expect(first.timing.durationMs).toBe(400)

		const pieceWithResolvedEndCap = {
			instance: {
				...makePieceInstance('inst2'),
				userDuration: undefined,
				resolvedEndCap: 350,
			},
		} as any
		const second = toResolvedPieceStatus(pieceWithResolvedEndCap)
		expect(second.timing.durationMs).toBe(250)
	})

	it('filters invalid abSessions entries', () => {
		const pieceExtended = {
			instance: {
				...makePieceInstance('inst3'),
				piece: {
					...makePieceInstance('inst3').piece,
					abSessions: [{ poolName: 'ok', sessionName: 'ok', playerId: 'p0' }, { poolName: 'bad' }],
				},
			},
		} as any

		const result = toResolvedPieceStatus(pieceExtended)
		expect(result.abSessions).toEqual([{ poolName: 'ok', sessionName: 'ok', playerId: 'p0' }])
	})

	describe('timers', () => {
		// renderedInPoint 1000 and renderedDuration 3000: the piece runs from 1s to 4s into its part
		const piece = (times: { plannedStartedPlayback?: number; plannedStoppedPlayback?: number } = {}) =>
			({
				renderedInPoint: 1000,
				renderedDuration: 3000,
				instance: { ...makePieceInstance('inst'), ...times },
			}) as any

		it('holds them at the offsets in the part while the part is not taken', () => {
			expect(toResolvedPieceStatus(piece()).timing).toMatchObject({
				countdown: { paused: true, duration: 1000 },
				played: null,
				remaining: { paused: true, duration: 3000 },
			})
		})

		it('counts down to the start of the piece once its part is on air, allowing for a play offset', () => {
			const timing = toResolvedPieceStatus(piece(), { plannedStartedPlayback: 10000, playOffset: 500 }).timing

			expect(timing.countdown).toEqual({ paused: false, zeroTime: 10500 })
			expect(timing.played).toBeNull()
		})

		it('runs played and remaining once the piece has started, with no countdown', () => {
			const timing = toResolvedPieceStatus(piece({ plannedStartedPlayback: 11000 }), {
				plannedStartedPlayback: 10000,
			}).timing

			expect(timing).toMatchObject({
				countdown: null,
				played: { paused: false, zeroTime: 11000 },
				remaining: { paused: false, zeroTime: 14000 },
			})
		})

		it('holds played and remaining once the piece has stopped', () => {
			const timing = toResolvedPieceStatus(
				piece({ plannedStartedPlayback: 11000, plannedStoppedPlayback: 13000 }),
				{ plannedStartedPlayback: 10000 }
			).timing

			expect(timing).toMatchObject({
				countdown: null,
				played: { paused: true, duration: -2000 },
				remaining: { paused: true, duration: 1000 },
			})
		})

		it('has no countdown for a piece that never started in a part that is done', () => {
			const timing = toResolvedPieceStatus(piece(), {
				plannedStartedPlayback: 10000,
				plannedStoppedPlayback: 12000,
			}).timing

			expect(timing.countdown).toBeNull()
		})

		it('has no remaining for a piece with no known end', () => {
			const timing = toResolvedPieceStatus(
				{
					renderedInPoint: 1000,
					instance: {
						...makePieceInstance('inst'),
						resolvedEndCap: undefined,
						piece: { ...makePieceInstance('inst').piece, enable: { start: 1000 } },
					},
				} as any,
				{ plannedStartedPlayback: 10000 }
			).timing

			expect(timing.durationMs).toBeUndefined()
			expect(timing.remaining).toBeNull()
		})
	})
})
