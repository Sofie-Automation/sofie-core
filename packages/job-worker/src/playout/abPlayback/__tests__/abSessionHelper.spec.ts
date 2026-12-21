import { describe, test, expect, beforeEach } from 'vitest'
import { PartInstanceId, PieceInstanceInfiniteId, PartId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { DBPartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import { DBRundown } from '@sofie-automation/corelib/dist/dataModel/Rundown'
import { ABSessionInfo } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { OnGenerateTimelineObjExt } from '@sofie-automation/corelib/dist/dataModel/Timeline'
import { clone, getRandomId, omit } from '@sofie-automation/corelib/dist/lib'
import { protectString, unprotectString } from '@sofie-automation/corelib/dist/protectedString'
import { MockJobContext, setupDefaultJobEnvironment } from '../../../__mocks__/context.js'
import _ from 'underscore'
import { setupDefaultRundownPlaylist, setupMockShowStyleCompound } from '../../../__mocks__/presetCollections.js'
import { AbSessionHelper } from '../abSessionHelper.js'
import { PieceInstance } from '@sofie-automation/corelib/dist/dataModel/PieceInstance'
import { TimelineObjectAbSessionInfo } from '@sofie-automation/shared-lib/dist/core/model/Timeline'

describe('AbSessionHelper', () => {
	let jobContext: MockJobContext
	beforeEach(async () => {
		jobContext = setupDefaultJobEnvironment()

		await setupMockShowStyleCompound(jobContext)
	})

	const getSessionId = (n: number): string => `session#${n}`
	function getSessionHelper(
		trackedAbSessions: ABSessionInfo[],
		...sortedPartInstances: Array<DBPartInstance | undefined>
	) {
		const partInstances = _.compact(sortedPartInstances)

		const abSessionHelper = new AbSessionHelper(partInstances, clone<ABSessionInfo[]>(trackedAbSessions ?? []))

		let nextId = 0
		abSessionHelper.getNewSessionId = () => getSessionId(nextId++)

		return abSessionHelper
	}

	function getAllKnownSessions(abSessionHelper: AbSessionHelper): ABSessionInfo[] {
		const sessions: ABSessionInfo[] = abSessionHelper.allKnownSessions
		expect(sessions).toBeTruthy()

		return sessions.map((s) => omit<ABSessionInfo & { keep?: boolean }, 'keep'>(s, 'keep'))
	}
	// function overwriteKnownSessions(context: TimelineEventContext, sessions: ABSessionInfo[]): void {
	// 	const context2 = context as any
	// 	context2._knownSessions = sessions
	// }
	function createPieceInstance(
		partInstanceId: PartInstanceId | string,
		infiniteInstanceId?: PieceInstanceInfiniteId
	): PieceInstance {
		// This defines only the minimum required values for the method we are calling
		const pieceInstance = {
			_id: getRandomId(),
			partInstanceId,
			infinite: infiniteInstanceId ? { infiniteInstanceId } : undefined,
		} as any

		return pieceInstance
	}
	function createTimelineObject(
		partInstanceId: PartInstanceId | string | null,
		infinitePieceInstanceId?: PieceInstanceInfiniteId,
		isLookahead?: boolean
	): OnGenerateTimelineObjExt {
		// This defines only the minimum required values for the method we are calling
		return {
			partInstanceId,
			infinitePieceInstanceId,
			isLookahead: !!isLookahead,
		} as any
	}
	function createPartInstance(id: string, partId: string, rank: number): DBPartInstance {
		// This defines only the minimum required values for the method we are calling
		return {
			_id: id,
			part: {
				_id: partId,
				_rank: rank,
			},
		} as any
	}

	const testSession0: TimelineObjectAbSessionInfo = {
		poolName: 'pool0',
		sessionName: 'name0',
	}
	const testSession1: TimelineObjectAbSessionInfo = {
		poolName: 'pool0',
		sessionName: 'name1',
	}
	const testSession2: TimelineObjectAbSessionInfo = {
		poolName: 'pool0',
		sessionName: 'name2',
	}

	const unqiueSession0: TimelineObjectAbSessionInfo = {
		...testSession0,
		sessionNameIsGloballyUnique: true,
	}
	const unqiueSession1: TimelineObjectAbSessionInfo = {
		...testSession1,
		sessionNameIsGloballyUnique: true,
	}

	test('getPieceABSession - knownSessions basic', async () => {
		const { rundownId } = await setupDefaultRundownPlaylist(jobContext)
		const rundown = (await jobContext.mockCollections.Rundowns.findOne(rundownId)) as DBRundown
		expect(rundown).toBeTruthy()

		// No sessions
		{
			const abSessionHelper = getSessionHelper([])
			expect(abSessionHelper.knownSessions).toEqual([])
		}

		// some sessions
		{
			const sessions: ABSessionInfo[] = [{ id: 'abc', name: 'no', isUniqueName: false }]
			// Mod the sessions to be returned by knownSessions
			const moddedSessions = sessions.map((s) => ({ ...s, keep: true }))
			const abSessionHelper = getSessionHelper(moddedSessions)
			expect(abSessionHelper.knownSessions).toEqual(sessions)
		}
	})

	test('getPieceABSession - bad parameters', async () => {
		const { rundownId } = await setupDefaultRundownPlaylist(jobContext)
		const rundown = (await jobContext.mockCollections.Rundowns.findOne(rundownId)) as DBRundown
		expect(rundown).toBeTruthy()

		{
			const abSessionHelper = getSessionHelper([])

			const piece1 = createPieceInstance(undefined as any)
			expect(() => abSessionHelper.getPieceABSession(piece1, testSession0)).toThrow(
				'Unknown partInstanceId in call to getPieceABSessionId'
			)

			const piece2 = createPieceInstance('defdef')
			expect(() => abSessionHelper.getPieceABSession(piece2, testSession0)).toThrow(
				'Unknown partInstanceId in call to getPieceABSessionId'
			)
		}

		{
			const tmpPartInstance = createPartInstance('abcdef', 'aaa', 1)
			const abSessionHelper = getSessionHelper([], tmpPartInstance)

			const piece0 = createPieceInstance('defdef')
			expect(() => abSessionHelper.getPieceABSession(piece0, testSession0)).toThrow(
				'Unknown partInstanceId in call to getPieceABSessionId'
			)

			const piece1 = createPieceInstance('abcdef')
			expect(abSessionHelper.getPieceABSession(piece1, testSession0).sessionId).toBeTruthy()
		}
	})

	test('getPieceABSession - normal session', async () => {
		const { rundownId } = await setupDefaultRundownPlaylist(jobContext)
		const rundown = (await jobContext.mockCollections.Rundowns.findOne(rundownId)) as DBRundown
		expect(rundown).toBeTruthy()

		const nextPartInstance = createPartInstance('abcdef', 'aaa', 1)
		const currentPartInstance = createPartInstance('12345', 'bbb', 0)
		const abSessionHelper = getSessionHelper([], currentPartInstance, nextPartInstance)

		// Get the id
		const piece0 = createPieceInstance(nextPartInstance._id)
		const expectedSessions: ABSessionInfo[] = [
			{
				id: getSessionId(0),
				infiniteInstanceId: undefined,
				name: 'pool0_name0',
				isUniqueName: false,
				partInstanceIds: [nextPartInstance._id],
			},
		]
		expect(abSessionHelper.getPieceABSession(piece0, testSession0).sessionId).toEqual(expectedSessions[0].id)
		expect(getAllKnownSessions(abSessionHelper)).toEqual(expectedSessions)
		expect(abSessionHelper.knownSessions).toHaveLength(1)

		// Should get the same id again
		expect(abSessionHelper.getPieceABSession(piece0, testSession0).sessionId).toEqual(expectedSessions[0].id)
		expect(getAllKnownSessions(abSessionHelper)).toEqual(expectedSessions)
		expect(abSessionHelper.knownSessions).toHaveLength(1)

		const piece1 = createPieceInstance(nextPartInstance._id)
		expect(abSessionHelper.getPieceABSession(piece1, testSession0).sessionId).toEqual(expectedSessions[0].id)
		expect(getAllKnownSessions(abSessionHelper)).toEqual(expectedSessions)
		expect(abSessionHelper.knownSessions).toHaveLength(1)

		// Try for the other part
		const piece2 = createPieceInstance(currentPartInstance._id)
		expect(abSessionHelper.getPieceABSession(piece2, testSession0).sessionId).not.toEqual(expectedSessions[0].id)
		expect(abSessionHelper.knownSessions).toHaveLength(2)

		// Or another name
		expect(abSessionHelper.getPieceABSession(piece1, testSession1).sessionId).not.toEqual(expectedSessions[0].id)
		expect(abSessionHelper.knownSessions).toHaveLength(3)
	})

	test('getPieceABSession - existing normal sessions', async () => {
		const { rundownId } = await setupDefaultRundownPlaylist(jobContext)
		const rundown = (await jobContext.mockCollections.Rundowns.findOne(rundownId)) as DBRundown
		expect(rundown).toBeTruthy()

		const nextPartInstance = createPartInstance('abcdef', 'aaa', 1)
		const currentPartInstance = createPartInstance('12345', 'bbb', 0)

		const expectedSessions: ABSessionInfo[] = [
			{
				id: 'current0',
				name: 'pool0_name0',
				isUniqueName: false,
				partInstanceIds: [currentPartInstance._id],
			},
			{
				id: 'current1',
				name: 'pool0_name1',
				isUniqueName: false,
				partInstanceIds: [currentPartInstance._id],
			},
			{
				id: 'next0',
				name: 'pool0_name0',
				isUniqueName: false,
				partInstanceIds: [nextPartInstance._id],
			},
		]

		const abSessionHelper = getSessionHelper(expectedSessions, currentPartInstance, nextPartInstance)

		// Reuse the ids
		const piece0 = createPieceInstance(currentPartInstance._id)
		expect(abSessionHelper.getPieceABSession(piece0, testSession0).sessionId).toEqual(expectedSessions[0].id)
		expect(getAllKnownSessions(abSessionHelper)).toEqual(expectedSessions)
		expect(abSessionHelper.knownSessions).toHaveLength(1)

		const piece1 = createPieceInstance(currentPartInstance._id)
		expect(abSessionHelper.getPieceABSession(piece1, testSession1).sessionId).toEqual(expectedSessions[1].id)
		expect(getAllKnownSessions(abSessionHelper)).toEqual(expectedSessions)
		expect(abSessionHelper.knownSessions).toHaveLength(2)

		const piece2 = createPieceInstance(nextPartInstance._id)
		expect(abSessionHelper.getPieceABSession(piece2, testSession0).sessionId).toEqual(expectedSessions[2].id)
		expect(getAllKnownSessions(abSessionHelper)).toEqual(expectedSessions)
		expect(abSessionHelper.knownSessions).toHaveLength(3)
	})

	test('getPieceABSession - continue normal session from previous part', async () => {
		const { rundownId } = await setupDefaultRundownPlaylist(jobContext)
		const rundown = (await jobContext.mockCollections.Rundowns.findOne(rundownId)) as DBRundown
		expect(rundown).toBeTruthy()

		const nextPartInstance = createPartInstance('abcdef', 'aaa', 1)
		const currentPartInstance = createPartInstance('12345', 'bbb', 0)

		const abSessionHelper = getSessionHelper([], currentPartInstance, nextPartInstance)

		const sessionId = getSessionId(0)
		const piece0 = createPieceInstance(currentPartInstance._id)
		expect(abSessionHelper.getPieceABSession(piece0, testSession0).sessionId).toEqual(sessionId)
		expect(abSessionHelper.knownSessions).toHaveLength(1)

		const piece2 = createPieceInstance(nextPartInstance._id)
		expect(abSessionHelper.getPieceABSession(piece2, testSession0).sessionId).toEqual(sessionId)
		expect(abSessionHelper.knownSessions).toHaveLength(1)
	})

	test('getPieceABSession - promote lookahead session from previous part', async () => {
		const { rundownId } = await setupDefaultRundownPlaylist(jobContext)
		const rundown = (await jobContext.mockCollections.Rundowns.findOne(rundownId)) as DBRundown
		expect(rundown).toBeTruthy()

		const previousPartInstance = createPartInstance('abcdef', 'aaa', 0)
		const currentPartInstance = createPartInstance('12345', 'bbb', 1)
		const distantPartId: PartId = protectString<PartId>('future-part')

		const lookaheadSessions: ABSessionInfo[] = [
			{
				id: 'lookahead0',
				name: 'pool0_name0',
				isUniqueName: false,
				lookaheadForPartId: currentPartInstance.part._id,
				partInstanceIds: [currentPartInstance._id],
			},
			{
				id: 'lookahead1',
				name: 'pool0_name1',
				isUniqueName: false,
				lookaheadForPartId: currentPartInstance.part._id,
				partInstanceIds: undefined,
			},
			{
				id: 'lookahead2',
				name: 'pool0_name2',
				isUniqueName: false,
				lookaheadForPartId: distantPartId,
				partInstanceIds: undefined,
			},
		]

		const abSessionHelper = getSessionHelper(lookaheadSessions, previousPartInstance, currentPartInstance)

		// lookahead0 is for us
		const piece0 = createPieceInstance(currentPartInstance._id)
		expect(abSessionHelper.getPieceABSession(piece0, testSession0).sessionId).toEqual('lookahead0')
		expect(abSessionHelper.knownSessions).toHaveLength(1)

		// lookahead1 is for us
		const piece1 = createPieceInstance(currentPartInstance._id)
		expect(abSessionHelper.getPieceABSession(piece1, testSession1).sessionId).toEqual('lookahead1')
		expect(abSessionHelper.knownSessions).toHaveLength(2)

		// lookahead2 is not for us, so we shouldnt get it
		const sessionId = getSessionId(0)
		const piece2 = createPieceInstance(currentPartInstance._id)
		expect(abSessionHelper.getPieceABSession(piece2, testSession2).sessionId).toEqual(sessionId)
		expect(abSessionHelper.knownSessions).toHaveLength(3)
	})

	test('getPieceABSession - infinite sessions', async () => {
		const { rundownId } = await setupDefaultRundownPlaylist(jobContext)
		const rundown = (await jobContext.mockCollections.Rundowns.findOne(rundownId)) as DBRundown
		expect(rundown).toBeTruthy()

		const nextPartInstance = createPartInstance('abcdef', 'aaa', 1)
		const currentPartInstance = createPartInstance('12345', 'bbb', 10)

		const abSessionHelper = getSessionHelper([], currentPartInstance, nextPartInstance)

		// Start a new infinite session
		const sessionId0 = getSessionId(0)
		const infinite0 = protectString<PieceInstanceInfiniteId>('infinite0')
		const piece0 = createPieceInstance(currentPartInstance._id, infinite0)
		expect(abSessionHelper.getPieceABSession(piece0, testSession0).sessionId).toEqual(sessionId0)
		expect(abSessionHelper.knownSessions).toHaveLength(1)

		// Double check the reuslt
		expect(abSessionHelper.getPieceABSession(piece0, testSession0).sessionId).toEqual(sessionId0)
		expect(abSessionHelper.knownSessions).toHaveLength(1)

		// Normal piece in the same part gets different id
		const sessionId1 = getSessionId(1)
		const piece1 = createPieceInstance(currentPartInstance._id)
		expect(abSessionHelper.getPieceABSession(piece1, testSession0).sessionId).toEqual(sessionId1)
		expect(abSessionHelper.knownSessions).toHaveLength(2)

		// Span session to a part with a lower rank
		const piece2 = createPieceInstance(nextPartInstance._id, infinite0)
		expect(abSessionHelper.getPieceABSession(piece2, testSession0).sessionId).toEqual(sessionId0)
		expect(abSessionHelper.knownSessions).toHaveLength(2)
	})

	test('getPieceABSession - unique session', async () => {
		const { rundownId } = await setupDefaultRundownPlaylist(jobContext)
		const rundown = (await jobContext.mockCollections.Rundowns.findOne(rundownId)) as DBRundown
		expect(rundown).toBeTruthy()

		const nextPartInstance = createPartInstance('abcdef', 'aaa', 1)
		const currentPartInstance = createPartInstance('12345', 'bbb', 0)
		const abSessionHelper = getSessionHelper([], currentPartInstance, nextPartInstance)

		// Get the id
		const piece0 = createPieceInstance(nextPartInstance._id)
		const expectedSessions: ABSessionInfo[] = [
			{
				id: getSessionId(0),
				name: 'pool0_name0',
				isUniqueName: true,
			},
		]
		expect(abSessionHelper.getPieceABSession(piece0, unqiueSession0).sessionId).toEqual(expectedSessions[0].id)
		expect(getAllKnownSessions(abSessionHelper)).toEqual(expectedSessions)
		expect(abSessionHelper.knownSessions).toHaveLength(1)

		// Should get the same id again
		expect(abSessionHelper.getPieceABSession(piece0, unqiueSession0).sessionId).toEqual(expectedSessions[0].id)
		expect(getAllKnownSessions(abSessionHelper)).toEqual(expectedSessions)
		expect(abSessionHelper.knownSessions).toHaveLength(1)

		const piece1 = createPieceInstance(nextPartInstance._id)
		expect(abSessionHelper.getPieceABSession(piece1, unqiueSession0).sessionId).toEqual(expectedSessions[0].id)
		expect(getAllKnownSessions(abSessionHelper)).toEqual(expectedSessions)
		expect(abSessionHelper.knownSessions).toHaveLength(1)

		// Try for the other part
		const piece2 = createPieceInstance(currentPartInstance._id)
		expect(abSessionHelper.getPieceABSession(piece2, unqiueSession0).sessionId).toEqual(expectedSessions[0].id)
		expect(abSessionHelper.knownSessions).toHaveLength(1)

		// Or the non-unique version
		expect(
			abSessionHelper.getPieceABSession(piece1, { ...unqiueSession0, sessionNameIsGloballyUnique: false })
				.sessionId
		).not.toEqual(expectedSessions[0].id)
		expect(abSessionHelper.knownSessions).toHaveLength(2)
	})

	test('getTimelineObjectAbSession - bad parameters', async () => {
		const { rundownId } = await setupDefaultRundownPlaylist(jobContext)
		const rundown = (await jobContext.mockCollections.Rundowns.findOne(rundownId)) as DBRundown
		expect(rundown).toBeTruthy()

		const abSessionHelper = getSessionHelper([])

		// no session needed
		expect(abSessionHelper.getTimelineObjectAbSession({} as any, testSession0)).toBeUndefined()

		// unknown partInstance
		const obj1 = createTimelineObject('abcd')
		expect(abSessionHelper.getTimelineObjectAbSession(obj1, testSession0)).toBeUndefined()
	})

	function generateGetTimelineObjectAbSessionIdSessions(
		currentPartInstance: DBPartInstance,
		nextPartInstance: DBPartInstance,
		distantPartId: PartId,
		infinite0: PieceInstanceInfiniteId,
		infinite1: PieceInstanceInfiniteId
	): ABSessionInfo[] {
		return [
			{
				id: 'current0',
				name: 'pool0_name0',
				isUniqueName: false,
				partInstanceIds: [currentPartInstance._id],
			},
			{
				id: 'current1',
				name: 'pool0_name1',
				isUniqueName: false,
				partInstanceIds: [currentPartInstance._id],
			},
			{
				id: 'next0',
				name: 'pool0_name0',
				isUniqueName: false,
				partInstanceIds: [nextPartInstance._id],
			},
			{
				id: 'lookahead0',
				name: 'pool0_name0',
				isUniqueName: false,
				lookaheadForPartId: currentPartInstance.part._id,
				partInstanceIds: [currentPartInstance._id],
			},
			{
				id: 'lookahead1',
				name: 'pool0_name1',
				isUniqueName: false,
				lookaheadForPartId: currentPartInstance.part._id,
				partInstanceIds: undefined,
			},
			{
				id: 'lookahead2',
				name: 'pool0_name2',
				isUniqueName: false,
				lookaheadForPartId: distantPartId,
				partInstanceIds: undefined,
			},
			{
				id: 'inf0',
				name: 'pool0_name0',
				isUniqueName: false,
				infiniteInstanceId: infinite0,
			},
			{
				id: 'inf1',
				name: 'pool0_name0',
				isUniqueName: false,
				infiniteInstanceId: infinite1,
			},
		]
	}

	test('getTimelineObjectAbSession - normal', async () => {
		const { rundownId } = await setupDefaultRundownPlaylist(jobContext)
		const rundown = (await jobContext.mockCollections.Rundowns.findOne(rundownId)) as DBRundown
		expect(rundown).toBeTruthy()

		const nextPartInstance = createPartInstance('abcdef', 'aaa', 1)
		const currentPartInstance = createPartInstance('12345', 'bbb', 10)

		const existingSessions = generateGetTimelineObjectAbSessionIdSessions(
			currentPartInstance,
			createPartInstance('unknown', 'unknwon1', 9),
			protectString<PartId>('nope'),
			protectString('infinite0'),
			protectString('infinite1')
		)

		const abSessionHelper = getSessionHelper(existingSessions, currentPartInstance, nextPartInstance)

		// no session recorded for partInstance
		const obj1 = createTimelineObject(nextPartInstance._id)
		expect(abSessionHelper.getTimelineObjectAbSession(obj1, testSession0)).toBeUndefined()

		// partInstance with session
		const obj2 = createTimelineObject(currentPartInstance._id)
		expect(abSessionHelper.getTimelineObjectAbSession(obj2, testSession0)?.sessionId).toEqual('current0')
		expect(abSessionHelper.getTimelineObjectAbSession(obj2, testSession1)?.sessionId).toEqual('current1')

		// // define a session now
		// overwriteKnownSessions(context, [{
		// 	{
		// 		id: 'current0',
		// 		name: 'pool0_name0',
		// 		partInstanceIds: [currentPartInstance._id],
		// 	},
		// }])

		// Ensure the sessions havent changed
		expect(getAllKnownSessions(abSessionHelper)).toEqual(existingSessions)
	})

	test('getTimelineObjectAbSession - lookahead', async () => {
		const { rundownId } = await setupDefaultRundownPlaylist(jobContext)
		const rundown = (await jobContext.mockCollections.Rundowns.findOne(rundownId)) as DBRundown
		expect(rundown).toBeTruthy()

		const nextPartInstance = createPartInstance('abcdef', 'aaa', 1)
		const currentPartInstance = createPartInstance('12345', 'bbb', 10)

		const distantPartId: PartId = protectString<PartId>('distant0')
		const existingSessions = generateGetTimelineObjectAbSessionIdSessions(
			currentPartInstance,
			nextPartInstance,
			distantPartId,
			protectString('infinite0'),
			protectString('infinite1')
		)

		const abSessionHelper = getSessionHelper([...existingSessions], currentPartInstance, nextPartInstance)

		// no session if no partId
		const obj1 = createTimelineObject(null, undefined, true)
		expect(abSessionHelper.getTimelineObjectAbSession(obj1, testSession0)).toBeUndefined()
		expect(abSessionHelper.knownSessions).toHaveLength(0)

		// existing 'distant' lookahead session
		const obj2 = createTimelineObject(unprotectString(distantPartId), undefined, true)
		expect(abSessionHelper.getTimelineObjectAbSession(obj2, testSession2)?.sessionId).toEqual('lookahead2')
		expect(abSessionHelper.knownSessions).toHaveLength(1)

		// new 'distant' lookahead session
		const obj2a = createTimelineObject(unprotectString(distantPartId), undefined, true)
		expect(abSessionHelper.getTimelineObjectAbSession(obj2a, testSession0)?.sessionId).toEqual(getSessionId(0))
		expect(abSessionHelper.knownSessions).toHaveLength(2)
		existingSessions.push({
			id: getSessionId(0),
			lookaheadForPartId: distantPartId,
			name: 'pool0_name0',
			isUniqueName: false,
		})

		// current partInstance session
		const obj3 = createTimelineObject(currentPartInstance._id, undefined, true)
		expect(abSessionHelper.getTimelineObjectAbSession(obj3, testSession1)?.sessionId).toEqual('current1')
		expect(abSessionHelper.knownSessions).toHaveLength(3)

		// next partInstance session
		const obj4 = createTimelineObject(nextPartInstance._id, undefined, true)
		expect(abSessionHelper.getTimelineObjectAbSession(obj4, testSession0)?.sessionId).toEqual('next0')
		expect(abSessionHelper.knownSessions).toHaveLength(4)

		// next partInstance new session
		const obj5 = createTimelineObject(nextPartInstance._id, undefined, true)
		expect(abSessionHelper.getTimelineObjectAbSession(obj5, testSession1)?.sessionId).toEqual(getSessionId(1))
		expect(abSessionHelper.knownSessions).toHaveLength(5)

		existingSessions.push({
			id: getSessionId(1),
			lookaheadForPartId: nextPartInstance.part._id,
			name: 'pool0_name1',
			isUniqueName: false,
			partInstanceIds: [nextPartInstance._id],
		})

		// Ensure the sessions havent changed
		expect(getAllKnownSessions(abSessionHelper)).toEqual(existingSessions)
	})

	test('getTimelineObjectAbSession - lookahead2', async () => {
		const { rundownId } = await setupDefaultRundownPlaylist(jobContext)
		const rundown = (await jobContext.mockCollections.Rundowns.findOne(rundownId)) as DBRundown
		expect(rundown).toBeTruthy()

		const nextPartInstance = createPartInstance('abcdef', 'aaa', 1)
		const currentPartInstance = createPartInstance('12345', 'bbb', 10)

		const distantPartId: PartId = protectString<PartId>('distant0')
		const infinite0: PieceInstanceInfiniteId = protectString('infinite0')
		const infinite1: PieceInstanceInfiniteId = protectString('infinite1')
		const existingSessions = generateGetTimelineObjectAbSessionIdSessions(
			currentPartInstance,
			nextPartInstance,
			distantPartId,
			infinite0,
			infinite1
		)

		const abSessionHelper = getSessionHelper([...existingSessions], currentPartInstance, nextPartInstance)

		const obj1 = createTimelineObject(currentPartInstance._id, infinite0)
		expect(abSessionHelper.getTimelineObjectAbSession(obj1, testSession0)?.sessionId).toEqual('inf0')
		expect(abSessionHelper.knownSessions).toHaveLength(1)

		const obj2 = createTimelineObject(null, infinite1)
		expect(abSessionHelper.getTimelineObjectAbSession(obj2, testSession0)?.sessionId).toEqual('inf1')
		expect(abSessionHelper.knownSessions).toHaveLength(2)

		const obj3 = createTimelineObject(null, protectString<PieceInstanceInfiniteId>('fake'))
		expect(abSessionHelper.getTimelineObjectAbSession(obj3, testSession0)).toBeUndefined()
		expect(abSessionHelper.knownSessions).toHaveLength(2)

		// Ensure the sessions havent changed
		expect(getAllKnownSessions(abSessionHelper)).toEqual(existingSessions)
	})

	test('getTimelineObjectAbSession - unique session', async () => {
		const { rundownId } = await setupDefaultRundownPlaylist(jobContext)
		const rundown = (await jobContext.mockCollections.Rundowns.findOne(rundownId)) as DBRundown
		expect(rundown).toBeTruthy()

		const nextPartInstance = createPartInstance('abcdef', 'aaa', 1)
		const currentPartInstance = createPartInstance('12345', 'bbb', 10)

		const existingSessions: ABSessionInfo[] = [
			{
				id: 'unique0',
				name: 'pool0_name0',
				isUniqueName: true,
			},
			{
				id: 'unique1',
				name: 'pool0_name1',
				isUniqueName: true,
			},
			{
				id: 'normal0',
				name: 'pool0_name0',
				isUniqueName: false,
				partInstanceIds: [currentPartInstance._id],
			},
		]

		const abSessionHelper = getSessionHelper(existingSessions, currentPartInstance, nextPartInstance)

		// no session recorded for partInstance
		const obj1 = createTimelineObject(nextPartInstance._id)
		expect(abSessionHelper.getTimelineObjectAbSession(obj1, unqiueSession0)?.sessionId).toEqual('unique0')

		// partInstance with session
		const obj2 = createTimelineObject(currentPartInstance._id)
		expect(abSessionHelper.getTimelineObjectAbSession(obj2, unqiueSession0)?.sessionId).toEqual('unique0')
		expect(abSessionHelper.getTimelineObjectAbSession(obj2, unqiueSession1)?.sessionId).toEqual('unique1')

		// Non unique sessions
		expect(abSessionHelper.getTimelineObjectAbSession(obj2, testSession0)?.sessionId).toEqual('normal0')
		expect(abSessionHelper.getTimelineObjectAbSession(obj1, testSession0)).toBeUndefined()

		// Ensure the sessions havent changed
		expect(getAllKnownSessions(abSessionHelper)).toEqual(existingSessions)
	})

	test('session decision reasons', async () => {
		const partInstance0 = createPartInstance('partInstance0', 'part0', 0)
		const partInstance1 = createPartInstance('partInstance1', 'part1', 1)

		const infiniteId = protectString<PieceInstanceInfiniteId>('infinite0')
		const abSessionHelper = getSessionHelper(
			[
				{
					id: 'lookahead0',
					name: 'pool0_name2',
					isUniqueName: false,
					lookaheadForPartId: protectString('part1'),
				},
				{
					id: 'infinite0',
					name: 'pool0_name1',
					isUniqueName: false,
					infiniteInstanceId: infiniteId,
				},
			],
			partInstance0,
			partInstance1
		)

		// Pieces
		expect(abSessionHelper.getPieceABSession(createPieceInstance(partInstance0._id), testSession0)).toEqual({
			sessionId: getSessionId(0),
			reason: 'new',
		})
		expect(abSessionHelper.getPieceABSession(createPieceInstance(partInstance0._id), testSession0)).toEqual({
			sessionId: getSessionId(0),
			reason: 'samePartInstance',
		})
		expect(abSessionHelper.getPieceABSession(createPieceInstance(partInstance1._id), testSession0)).toEqual({
			sessionId: getSessionId(0),
			reason: 'continuedFromPreviousPart',
		})
		expect(abSessionHelper.getPieceABSession(createPieceInstance(partInstance1._id), testSession2)).toEqual({
			sessionId: 'lookahead0',
			reason: 'promotedLookahead',
		})
		expect(
			abSessionHelper.getPieceABSession(createPieceInstance(partInstance1._id, infiniteId), testSession1)
		).toEqual({
			sessionId: 'infinite0',
			reason: 'infinite',
		})
		expect(abSessionHelper.getPieceABSession(createPieceInstance(partInstance1._id), unqiueSession0)).toEqual({
			sessionId: getSessionId(1),
			reason: 'globallyUnique',
		})

		// Timeline objects
		expect(
			abSessionHelper.getTimelineObjectAbSession(createTimelineObject(partInstance0._id), testSession0)
		).toEqual({
			sessionId: getSessionId(0),
			reason: 'samePartInstance',
		})
		expect(
			abSessionHelper.getTimelineObjectAbSession(createTimelineObject(null, infiniteId), testSession1)
		).toEqual({
			sessionId: 'infinite0',
			reason: 'infinite',
		})
		expect(
			abSessionHelper.getTimelineObjectAbSession(createTimelineObject('part5', undefined, true), testSession0)
		).toEqual({
			sessionId: getSessionId(2),
			reason: 'lookaheadNew',
		})
		expect(
			abSessionHelper.getTimelineObjectAbSession(createTimelineObject('part5', undefined, true), testSession0)
		).toEqual({
			sessionId: getSessionId(2),
			reason: 'lookaheadExisting',
		})
		expect(abSessionHelper.getTimelineObjectAbSession(createTimelineObject('part5'), testSession0)).toBeUndefined()
		expect(abSessionHelper.getTimelineObjectAbSession(createTimelineObject(null), unqiueSession0)).toEqual({
			sessionId: getSessionId(1),
			reason: 'globallyUnique',
		})
	})
})
