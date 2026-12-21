import { describe, test, expect } from 'vitest'
import { ABResolverOptions } from '@sofie-automation/blueprints-integration'
import { AssignmentResult, resolveAbAssignmentsFromRequests, SessionRequest } from '../abPlaybackResolver.js'

const resolverOptions: ABResolverOptions = {
	idealGapBefore: 1000,
	nowWindow: 2000,
}

describe('resolveAbAssignmentsFromRequests', () => {
	const TWO_SLOTS = [1, 2]
	const THREE_SLOTS = [1, 2, 3]

	function expectGotPlayer(res: AssignmentResult, id: string, playerId: number | undefined): void {
		const req = res.requests.find((r) => r.id === id)
		expect(req).toBeTruthy()
		expect(req?.playerId).toEqual(playerId)
	}

	test('No pending should do nothing', () => {
		const requests: SessionRequest[] = [
			// Note: these should all collide
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: undefined,
				playerId: 1,
				pieceNames: [],
			},
			{
				id: 'b',
				name: 'b',
				start: 1000,
				end: undefined,
				playerId: 1,
				pieceNames: [],
			},
			{
				id: 'c',
				name: 'c',
				start: 1000,
				end: undefined,
				playerId: 1,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([])
		expect(res.requests).toEqual(requests)
	})

	test('Very basic scenario', () => {
		const requests: SessionRequest[] = [
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: undefined,
				pieceNames: [],
			},
			{
				id: 'b',
				name: 'b',
				start: 2000,
				end: undefined,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([])
		expectGotPlayer(res, 'a', 1)
		expectGotPlayer(res, 'b', 2)
	})

	test('Very basic scenario - sticky', () => {
		const requests: SessionRequest[] = [
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: undefined,
				playerId: 2,
				pieceNames: [],
			},
			{
				id: 'b',
				name: 'b',
				start: 2000,
				end: undefined,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([])
		expectGotPlayer(res, 'a', 2)
		expectGotPlayer(res, 'b', 1)
	})

	test('Very basic collision', () => {
		const requests: SessionRequest[] = [
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: undefined,
				pieceNames: [],
			},
			{
				id: 'b',
				name: 'b',
				start: 2000,
				end: undefined,
				pieceNames: [],
			},
			{
				id: 'c',
				name: 'c',
				start: 3000,
				end: undefined,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([{ id: 'c', name: 'c', pieceNames: [] }])
		expectGotPlayer(res, 'a', 1)
		expectGotPlayer(res, 'b', 2)
		expectGotPlayer(res, 'c', undefined)
	})

	test('Very basic collision - sticky', () => {
		const requests: SessionRequest[] = [
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: undefined,
				playerId: 2,
				pieceNames: [],
			},
			{
				id: 'b',
				name: 'b',
				start: 2000,
				end: undefined,
				pieceNames: [],
			},
			{
				id: 'c',
				name: 'c',
				start: 3000,
				end: undefined,
				playerId: 1,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([{ id: 'b', name: 'b', pieceNames: [] }])
		expectGotPlayer(res, 'a', 2)
		expectGotPlayer(res, 'b', undefined)
		expectGotPlayer(res, 'c', 1)
	})

	test('Immediate playback', () => {
		const requests: SessionRequest[] = [
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: 10000,
				playerId: 2,
				pieceNames: [],
			},
			{
				id: 'b',
				name: 'b',
				start: 2000,
				end: 10500,
				playerId: 1,
				pieceNames: [],
			},
			{
				id: 'c',
				name: 'c',
				start: 10900,
				end: undefined,
				pieceNames: [],
			},
			{
				id: 'd',
				name: 'd',
				start: 10950,
				end: undefined,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([])
		expectGotPlayer(res, 'a', 2)
		expectGotPlayer(res, 'b', 1)
		expectGotPlayer(res, 'c', 1)
		expectGotPlayer(res, 'd', 2)
	})

	test('Immediate playback - gaps before', () => {
		const requests: SessionRequest[] = [
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: 9000,
				playerId: 2,
				pieceNames: [],
			},
			{
				id: 'b',
				name: 'b',
				start: 2000,
				end: 8500,
				playerId: 1,
				pieceNames: [],
			},
			{
				id: 'c',
				name: 'c',
				start: 10900,
				end: undefined,
				pieceNames: [],
			},
			{
				id: 'd',
				name: 'd',
				start: 10950,
				end: undefined,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([])
		expectGotPlayer(res, 'a', 2)
		expectGotPlayer(res, 'b', 1)
		expectGotPlayer(res, 'c', 1)
		expectGotPlayer(res, 'd', 2)
	})

	test('Future request', () => {
		const requests: SessionRequest[] = [
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: 15000,
				playerId: 3,
				pieceNames: [],
			},
			{
				id: 'b',
				name: 'b',
				start: 2000,
				end: 16000,
				playerId: 1,
				pieceNames: [],
			},
			{
				id: 'c',
				name: 'c',
				start: 20000,
				end: 40000,
				pieceNames: [],
			},
			{
				id: 'd',
				name: 'd',
				start: 30000,
				end: undefined,
				playerId: 1,
				pieceNames: [],
			},
			{
				id: 'e',
				name: 'e',
				start: 35000,
				end: undefined,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, THREE_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([])
		expectGotPlayer(res, 'a', 3)
		expectGotPlayer(res, 'b', 1)
		expectGotPlayer(res, 'c', 2)
		expectGotPlayer(res, 'd', 1)
		expectGotPlayer(res, 'e', 3)
	})

	test('Run adlib bak', () => {
		const requests: SessionRequest[] = [
			// current part
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: undefined,
				playerId: 2,
				pieceNames: [],
			},
			// adlib
			{
				id: 'b',
				name: 'b',
				start: 10000,
				end: undefined,
				pieceNames: [],
			},
			// lookaheads
			{
				id: 'c',
				name: 'c',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				playerId: 1,
				lookaheadRank: 1,
				pieceNames: [],
			},
			{
				id: 'd',
				name: 'd',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				lookaheadRank: 2,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([])
		expectGotPlayer(res, 'a', 2)
		expectGotPlayer(res, 'b', 1)
		expectGotPlayer(res, 'c', undefined)
		expectGotPlayer(res, 'd', undefined)
	})

	test('Run adlib bts', () => {
		const requests: SessionRequest[] = [
			// current part
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: 10500,
				playerId: 2,
				pieceNames: [],
			},
			// adlib
			{
				id: 'b',
				name: 'b',
				start: 10000,
				end: undefined,
				pieceNames: [],
			},
			// lookaheads (in order of future use)
			{
				id: 'c',
				name: 'c',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				playerId: 1,
				lookaheadRank: 1,
				pieceNames: [],
			},
			{
				id: 'd',
				name: 'd',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				playerId: 2,
				lookaheadRank: 2,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([])
		expectGotPlayer(res, 'a', 2)
		expectGotPlayer(res, 'b', 1)
		expectGotPlayer(res, 'c', 2)
		expectGotPlayer(res, 'd', undefined)
	})
	test('Run adlib bts x2', () => {
		const requests: SessionRequest[] = [
			// current part
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: 9500,
				playerId: 2,
				pieceNames: [],
			},
			// adlib
			{
				id: 'b',
				name: 'b',
				start: 10000,
				end: undefined,
				pieceNames: [],
			},
			// adlib
			{
				id: 'e',
				name: 'e',
				start: 10000,
				end: undefined,
				pieceNames: [],
			},
			// lookaheads (in order of future use)
			{
				id: 'c',
				name: 'c',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				playerId: 1,
				lookaheadRank: 1,
				pieceNames: [],
			},
			{
				id: 'd',
				name: 'd',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				playerId: 2,
				lookaheadRank: 2,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([])
		expectGotPlayer(res, 'a', 2)
		expectGotPlayer(res, 'b', 1)
		expectGotPlayer(res, 'e', 2)
		expectGotPlayer(res, 'c', undefined)
		expectGotPlayer(res, 'd', undefined)
	})
	test('Run timed adlib bts', () => {
		const requests: SessionRequest[] = [
			// current part
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: 10500,
				playerId: 2,
				pieceNames: [],
			},
			// adlib
			{
				id: 'b',
				name: 'b',
				start: 10000,
				end: 15000,
				pieceNames: [],
			},
			// lookaheads (in order of future use)
			{
				id: 'c',
				name: 'c',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				playerId: 1,
				lookaheadRank: 1,
				pieceNames: [],
			},
			{
				id: 'd',
				name: 'd',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				playerId: 2,
				lookaheadRank: 2,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([])
		expectGotPlayer(res, 'a', 2)
		expectGotPlayer(res, 'b', 1)
		expectGotPlayer(res, 'c', 2) // moved so that it alternates
		expectGotPlayer(res, 'd', 1)
	})

	test('Autonext run bts', () => {
		const requests: SessionRequest[] = [
			// current part
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: 10500,
				playerId: 2,
				pieceNames: [],
			},
			// adlib
			{
				id: 'b',
				name: 'b',
				start: 10000,
				end: 20500,
				pieceNames: [],
			},
			// next part
			{
				id: 'a',
				name: 'a',
				start: 20000,
				end: undefined,
				playerId: 1,
				pieceNames: [],
			},
			// lookaheads (in order of future use)
			{
				id: 'c',
				name: 'c',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				playerId: 2,
				lookaheadRank: 1,
				pieceNames: [],
			},
			{
				id: 'd',
				name: 'd',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				lookaheadRank: 2,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([])
		expectGotPlayer(res, 'a', 2)
		expectGotPlayer(res, 'b', 1)
		expectGotPlayer(res, 'c', 2)
		expectGotPlayer(res, 'd', undefined)
	})

	test('Autonext run bts in 5s', () => {
		const requests: SessionRequest[] = [
			// current part
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: 10500,
				playerId: 2,
				pieceNames: [],
			},
			// adlib
			{
				id: 'b',
				name: 'b',
				start: 10000,
				end: 20500,
				pieceNames: [],
			},
			// next part
			{
				id: 'e',
				name: 'e',
				start: 20000,
				end: undefined,
				playerId: 1,
				pieceNames: [],
			},
			// lookaheads (in order of future use)
			{
				id: 'c',
				name: 'c',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				playerId: 2,
				lookaheadRank: 1,
				pieceNames: [],
			},
			{
				id: 'd',
				name: 'd',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				lookaheadRank: 2,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 5000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([])
		expectGotPlayer(res, 'a', 2)
		expectGotPlayer(res, 'b', 1)
		expectGotPlayer(res, 'e', 2)
		expectGotPlayer(res, 'c', 1)
		expectGotPlayer(res, 'd', undefined)
	})

	test('Autonext lookahead assignment with more clips than players', () => {
		const requests: SessionRequest[] = [
			// first part
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: 5000,
				playerId: 1,
				pieceNames: ['p1'],
			},
			// second part
			{
				id: 'b',
				name: 'b',
				start: 5000,
				end: 10000,
				playerId: 2,
				pieceNames: ['p2'],
			},
			// third part
			{
				id: 'c',
				name: 'c',
				start: 10000,
				end: 15000,
				playerId: 1,
				pieceNames: ['p3'],
			},
			// lookaheads (in order of future use)
			{
				id: 'z',
				name: 'z',
				start: 0,
				end: 100,
				lookaheadRank: 1,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 5100)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([])
		expectGotPlayer(res, 'a', 1)
		expectGotPlayer(res, 'b', 2)
		expectGotPlayer(res, 'c', 1)
		expectGotPlayer(res, 'z', 2)
	})

	test('Preserve on-air optional over a required', () => {
		const requests: SessionRequest[] = [
			// current part
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: undefined,
				playerId: 2,
				pieceNames: [],
			},
			// bak
			{
				id: 'b',
				name: 'b',
				start: 5000,
				optional: true,
				playerId: 1,
				end: undefined,
				pieceNames: [],
			},
			// adlib
			{
				id: 'c',
				name: 'c',
				start: 10000,
				end: undefined,
				pieceNames: [],
			},
			// lookaheads
			{
				id: 'd',
				name: 'd',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				lookaheadRank: 1,
				pieceNames: [],
			},
			{
				id: 'e',
				name: 'e',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				lookaheadRank: 2,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([{ id: 'c', name: 'c', pieceNames: [] }])
		expectGotPlayer(res, 'a', 2)
		expectGotPlayer(res, 'b', 1)
		expectGotPlayer(res, 'c', undefined)
		expectGotPlayer(res, 'd', undefined)
	})
	test('Preserve visible lookahead assignment', () => {
		const requests: SessionRequest[] = [
			// current clip
			{
				id: 'a',
				name: 'a',
				start: 1000,
				end: undefined,
				playerId: 2,
				pieceNames: [],
			},
			// previous clip
			{
				id: 'b',
				name: 'b',
				start: 0,
				playerId: 1,
				end: 5000,
				pieceNames: [],
			},
			// lookaheads
			{
				id: 'd',
				name: 'd',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				lookaheadRank: 1,
				pieceNames: [],
			},
			{
				id: 'e',
				name: 'e',
				start: Number.POSITIVE_INFINITY,
				playerId: 3, // From before
				end: undefined,
				lookaheadRank: 2,
				pieceNames: [],
			},
			{
				id: 'f',
				name: 'f',
				start: Number.POSITIVE_INFINITY,
				end: undefined,
				lookaheadRank: 3,
				pieceNames: [],
			},
		]

		const res = resolveAbAssignmentsFromRequests(resolverOptions, THREE_SLOTS, requests, 10000)
		expect(res).toBeTruthy()
		expect(res.failedOptional).toEqual([])
		expect(res.failedRequired).toEqual([])
		expectGotPlayer(res, 'a', 2)
		expectGotPlayer(res, 'b', 1)
		expectGotPlayer(res, 'd', 1)
		expectGotPlayer(res, 'e', 3)
		expectGotPlayer(res, 'f', undefined)
	})

	describe('add/remove players', () => {
		test('reshuffle lookahead when removing player', () => {
			const requests: SessionRequest[] = [
				// current clip
				{
					id: 'a',
					name: 'a',
					start: 1000,
					end: undefined,
					playerId: 2,
					pieceNames: [],
				},
				// previous clip
				{
					id: 'b',
					name: 'b',
					start: 0,
					playerId: 1,
					end: 5000,
					pieceNames: [],
				},
				// lookaheads
				{
					id: 'd',
					name: 'd',
					start: Number.POSITIVE_INFINITY,
					end: undefined,
					lookaheadRank: 1,
					playerId: 1,
					pieceNames: [],
				},
				{
					id: 'e',
					name: 'e',
					start: Number.POSITIVE_INFINITY,
					playerId: 3, // From before
					end: undefined,
					lookaheadRank: 2,
					pieceNames: [],
				},
				{
					id: 'f',
					name: 'f',
					start: Number.POSITIVE_INFINITY,
					end: undefined,
					lookaheadRank: 3,
					playerId: 2,
					pieceNames: [],
				},
			]

			const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
			expect(res).toBeTruthy()
			expect(res.failedOptional).toEqual([])
			expect(res.failedRequired).toEqual([])
			expectGotPlayer(res, 'a', 2)
			expectGotPlayer(res, 'b', 1)
			expectGotPlayer(res, 'd', 1)
			expectGotPlayer(res, 'e', undefined)
			expectGotPlayer(res, 'f', undefined)
		})

		test('reshuffle current when removing player', () => {
			const requests: SessionRequest[] = [
				// current clip
				{
					id: 'a',
					name: 'a',
					start: 1000,
					end: undefined,
					playerId: 3,
					pieceNames: [],
				},
				// previous clip
				{
					id: 'b',
					name: 'b',
					start: 0,
					playerId: 1,
					end: 5000,
					pieceNames: [],
				},
				// lookaheads
				{
					id: 'd',
					name: 'd',
					start: Number.POSITIVE_INFINITY,
					end: undefined,
					lookaheadRank: 1,
					playerId: 1,
					pieceNames: [],
				},
				{
					id: 'e',
					name: 'e',
					start: Number.POSITIVE_INFINITY,
					playerId: 2,
					end: undefined,
					lookaheadRank: 2,
					pieceNames: [],
				},
			]

			const res = resolveAbAssignmentsFromRequests(resolverOptions, TWO_SLOTS, requests, 10000)
			expect(res).toBeTruthy()
			expect(res.failedOptional).toEqual([])
			expect(res.failedRequired).toEqual([])
			expectGotPlayer(res, 'a', 2)
			expectGotPlayer(res, 'b', 1)
			expectGotPlayer(res, 'd', 1)
			expectGotPlayer(res, 'e', undefined)
		})

		test('add player allows distributing timed clips', () => {
			const requests: SessionRequest[] = [
				// current clip
				{
					id: 'a',
					name: 'a',
					start: 1000,
					end: 11000,
					playerId: 1,
					pieceNames: [],
				},
				{
					id: 'b',
					name: 'b',
					start: 13000, // soon
					end: undefined,
					playerId: 1,
					pieceNames: [],
				},
				{
					id: 'c',
					name: 'c',
					start: 1000,
					end: undefined,
					playerId: 2,
					pieceNames: [],
				},
				// lookaheads
				{
					id: 'd',
					name: 'd',
					start: Number.POSITIVE_INFINITY,
					end: undefined,
					lookaheadRank: 1,
					playerId: 1,
					pieceNames: [],
				},
				{
					id: 'e',
					name: 'e',
					start: Number.POSITIVE_INFINITY,
					playerId: 2,
					end: undefined,
					lookaheadRank: 2,
					pieceNames: [],
				},
			]

			const res = resolveAbAssignmentsFromRequests(resolverOptions, THREE_SLOTS, requests, 10000)
			expect(res).toBeTruthy()
			expect(res.failedOptional).toEqual([])
			expect(res.failedRequired).toEqual([])
			expectGotPlayer(res, 'a', 1)
			expectGotPlayer(res, 'b', 3)
			expectGotPlayer(res, 'c', 2)
			expectGotPlayer(res, 'd', 1)
			expectGotPlayer(res, 'e', undefined)
		})
	})

	describe('decisions', () => {
		test('single player', () => {
			const res = resolveAbAssignmentsFromRequests(
				resolverOptions,
				[1],
				[{ id: 'a', name: 'a', start: 1000, end: undefined, pieceNames: [] }],
				10000
			)
			expect(res.decisions).toEqual([expect.objectContaining({ step: 'singlePlayer', playerId: 1 })])
		})

		test('nothing pending', () => {
			const res = resolveAbAssignmentsFromRequests(
				resolverOptions,
				TWO_SLOTS,
				[{ id: 'a', name: 'a', start: 1000, end: undefined, playerId: 2, pieceNames: [] }],
				10000
			)
			expect(res.decisions).toEqual([expect.objectContaining({ step: 'nothingPending' })])
		})

		test('pack dense, with a failure', () => {
			const res = resolveAbAssignmentsFromRequests(
				resolverOptions,
				TWO_SLOTS,
				[
					{ id: 'a', name: 'a', start: 1000, end: undefined, pieceNames: [] },
					{ id: 'b', name: 'b', start: 2000, end: undefined, playerId: 5, pieceNames: [] },
					{ id: 'c', name: 'c', start: 3000, end: undefined, pieceNames: [] },
				],
				10000
			)
			expectGotPlayer(res, 'a', 1)
			expectGotPlayer(res, 'b', 2)
			expectGotPlayer(res, 'c', undefined)

			expect(res.decisions).toEqual([
				expect.objectContaining({ step: 'droppedUnknownPlayer', sessionId: 'b', playerId: 5 }),
				expect.objectContaining({
					step: 'assigned',
					sessionId: 'a',
					playerId: 1,
					rule: 'packDense:gapBefore',
				}),
				expect.objectContaining({
					step: 'assigned',
					sessionId: 'b',
					playerId: 2,
					rule: 'packDense:gapBefore',
					availability: [
						{ playerId: 1, before: null, after: null, clashes: ['a'] },
						{ playerId: 2, before: null, after: null, clashes: [] },
					],
				}),
				expect.objectContaining({
					step: 'failed',
					sessionId: 'c',
					availability: [
						{ playerId: 1, before: null, after: null, clashes: ['a'] },
						{ playerId: 2, before: null, after: null, clashes: ['b'] },
					],
				}),
			])
		})

		test('stale assignment and lookahead', () => {
			const res = resolveAbAssignmentsFromRequests(
				resolverOptions,
				TWO_SLOTS,
				[
					{ id: 'a', name: 'a', start: 1000, end: 5000, playerId: 1, pieceNames: ['p1'] },
					{ id: 'b', name: 'b', start: 5000, end: 10000, playerId: 2, pieceNames: ['p2'] },
					{ id: 'c', name: 'c', start: 10000, end: 15000, playerId: 1, pieceNames: ['p3'] },
					{ id: 'y', name: 'y', start: 0, end: 100, lookaheadRank: 2, playerId: 1, pieceNames: [] },
					{ id: 'z', name: 'z', start: 0, end: 100, lookaheadRank: 1, pieceNames: [] },
				],
				5100
			)
			expectGotPlayer(res, 'c', 1)
			expectGotPlayer(res, 'y', 1)
			expectGotPlayer(res, 'z', 2)

			expect(res.decisions).toEqual([
				expect.objectContaining({ step: 'lookaheadReset', sessionId: 'y', playerId: 1 }),
				expect.objectContaining({ step: 'clearedStale', sessionId: 'c', playerId: 1, causedBy: 'a' }),
				expect.objectContaining({
					step: 'assigned',
					sessionId: 'c',
					playerId: 1,
					rule: 'spread:nothingAfter',
				}),
				expect.objectContaining({
					step: 'lookaheadAssigned',
					sessionId: 'z',
					playerId: 2,
					rule: 'lookahead:freeSoon',
				}),
				expect.objectContaining({
					step: 'lookaheadAssigned',
					sessionId: 'y',
					playerId: 1,
					rule: 'lookahead:freeSoon',
				}),
			])
		})

		test('sessions without a player are not reported as cleared', () => {
			const res = resolveAbAssignmentsFromRequests(
				resolverOptions,
				TWO_SLOTS,
				[
					{ id: 'a', name: 'a', start: 1000, end: 5000, pieceNames: ['p1'] },
					{ id: 'b', name: 'b', start: 20000, end: 25000, pieceNames: ['p2'] },
				],
				5100
			)
			expect(res.decisions.map((d) => d.step)).toEqual(['assigned', 'assigned'])
		})

		test('lookahead not assigned when there are not enough players', () => {
			const res = resolveAbAssignmentsFromRequests(
				resolverOptions,
				TWO_SLOTS,
				[
					{ id: 'a', name: 'a', start: 1000, end: undefined, playerId: 1, pieceNames: ['p1'] },
					{ id: 'y', name: 'y', start: 0, end: 100, lookaheadRank: 2, pieceNames: [] },
					{ id: 'z', name: 'z', start: 0, end: 100, lookaheadRank: 1, pieceNames: [] },
				],
				5100
			)
			expectGotPlayer(res, 'y', undefined)
			expectGotPlayer(res, 'z', 2)

			expect(res.decisions).toEqual([
				expect.objectContaining({
					step: 'lookaheadAssigned',
					sessionId: 'z',
					playerId: 2,
					rule: 'lookahead:freeNow',
				}),
				expect.objectContaining({ step: 'lookaheadUnassigned', sessionId: 'y' }),
			])
		})
	})
})
