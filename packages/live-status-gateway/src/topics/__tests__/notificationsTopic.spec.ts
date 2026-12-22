import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { makeMockHandlers, makeMockLogger, makeMockSubscriber, makeTestPlaylist } from './utils.js'
import { protectString } from '@sofie-automation/server-core-integration'
import { NoteDisplayTarget, NoteSeverity } from '@sofie-automation/blueprints-integration'
import {
	type DBNotificationObj,
	DBNotificationTargetType,
} from '@sofie-automation/corelib/dist/dataModel/Notifications'
import type { UISegmentNote } from '@sofie-automation/corelib/dist/dataModel/Notes'
import type {
	NotificationId,
	PartId,
	PartInstanceId,
	RundownId,
	RundownPlaylistId,
	SegmentId,
	StudioId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import { NotificationsTopic } from '../notificationsTopic.js'

const studioId = protectString<StudioId>('studio0')
const rundownId = protectString<RundownId>('rundown0')
const segmentId = protectString<SegmentId>('segment0')

function makeNotification(id: string, relatedTo: DBNotificationObj['relatedTo'], cleared?: boolean): DBNotificationObj {
	const base = {
		_id: protectString<NotificationId>(id),
		category: 'test',
		localId: id,
		relatedTo,
		created: 1000,
		modified: 2000,
	}
	return cleared
		? { ...base, cleared: true }
		: { ...base, severity: NoteSeverity.INFO, message: { key: 'Message {{n}}', args: { n: id } } }
}

function makeSegmentNote(id: string, partId: string | undefined, extra?: Partial<UISegmentNote>): UISegmentNote {
	return {
		_id: protectString(id),
		playlistId: protectString<RundownPlaylistId>('playlist0'),
		rundownId,
		segmentId,
		source: 'ingest',
		note: {
			type: NoteSeverity.WARNING,
			message: { key: 'Note {{id}}', args: { id } },
			rank: 0,
			localId: id,
			display: [NoteDisplayTarget.SegmentHeader],
			origin: {
				name: 'Part',
				rundownId,
				segmentId,
				partId: partId ? protectString<PartId>(partId) : undefined,
				partInstanceId:
					extra?.source === 'playout' ? protectString<PartInstanceId>('partInstance0') : undefined,
			},
		},
		...extra,
	}
}

describe('NotificationsTopic', () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: 5000 })
	})
	afterEach(() => {
		vi.useRealTimers()
	})

	it('combines notifications with the resolved segment notes', () => {
		const handlers = makeMockHandlers()
		const topic = new NotificationsTopic(makeMockLogger(), handlers)
		const mockSubscriber = makeMockSubscriber()

		const playlist = makeTestPlaylist()
		playlist.studioId = studioId
		handlers.playlistHandler.notify(playlist)

		handlers.notificationsHandler.notify([
			makeNotification('rundownNote', { type: DBNotificationTargetType.RUNDOWN, studioId, rundownId }),
			makeNotification('clearedNote', { type: DBNotificationTargetType.RUNDOWN, studioId, rundownId }, true),
			makeNotification('partInstanceNote', {
				type: DBNotificationTargetType.PARTINSTANCE,
				studioId,
				rundownId,
				partInstanceId: protectString('partInstance0'),
			}),
		])

		handlers.segmentNotesHandler.notify([
			makeSegmentNote('segmentNote', undefined),
			makeSegmentNote('partNote', 'part0'),
			makeSegmentNote('playoutNote', 'part0', { source: 'playout', created: 3000, modified: 4000 }),
		])

		topic.addSubscriber(mockSubscriber)

		// eslint-disable-next-line @typescript-eslint/unbound-method
		expect(mockSubscriber.send).toHaveBeenCalledTimes(1)
		expect(JSON.parse(mockSubscriber.send.mock.calls[0][0] as string)).toEqual({
			event: 'notifications',
			activeNotifications: [
				{
					_id: 'rundownNote',
					severity: 'info',
					message: 'Message rundownNote',
					relatedTo: { type: 'rundown', studioId: 'studio0', rundownId: 'rundown0' },
					display: ['notificationCenter'],
					created: 1000,
					modified: 2000,
				},
				{
					_id: 'segmentNote',
					severity: 'warning',
					message: 'Note segmentNote',
					relatedTo: { type: 'segment', studioId: 'studio0', rundownId: 'rundown0', segmentId: 'segment0' },
					display: ['segmentHeader'],
					created: 5000,
					modified: 5000,
				},
				{
					_id: 'partNote',
					severity: 'warning',
					message: 'Note partNote',
					relatedTo: {
						type: 'part',
						studioId: 'studio0',
						rundownId: 'rundown0',
						segmentId: 'segment0',
						partId: 'part0',
					},
					display: ['segmentHeader'],
					created: 5000,
					modified: 5000,
				},
				{
					_id: 'playoutNote',
					severity: 'warning',
					message: 'Note playoutNote',
					relatedTo: {
						type: 'part',
						studioId: 'studio0',
						rundownId: 'rundown0',
						segmentId: 'segment0',
						partId: 'part0',
						partInstanceId: 'partInstance0',
					},
					display: ['segmentHeader'],
					created: 3000,
					modified: 4000,
				},
			],
		})
	})

	it('keeps the first seen time of segment notes without timestamps', () => {
		const handlers = makeMockHandlers()
		const topic = new NotificationsTopic(makeMockLogger(), handlers)
		const mockSubscriber = makeMockSubscriber()

		const playlist = makeTestPlaylist()
		playlist.studioId = studioId
		handlers.playlistHandler.notify(playlist)
		handlers.notificationsHandler.notify([])
		handlers.segmentNotesHandler.notify([makeSegmentNote('segmentNote', undefined)])

		topic.addSubscriber(mockSubscriber)

		vi.setSystemTime(8000)
		topic.addSubscriber(mockSubscriber)

		// eslint-disable-next-line @typescript-eslint/unbound-method
		expect(mockSubscriber.send).toHaveBeenCalledTimes(2)
		const second = JSON.parse(mockSubscriber.send.mock.calls[1][0] as string)
		expect(second.activeNotifications[0]).toMatchObject({ created: 5000, modified: 5000 })
	})
})
