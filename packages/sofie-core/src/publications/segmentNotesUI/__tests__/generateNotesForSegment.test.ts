import { describe, test, expect } from 'vitest'
import { NoteDisplayTarget, NoteSeverity } from '@sofie-automation/blueprints-integration'
import {
	NotificationId,
	PartId,
	PartInstanceId,
	RundownId,
	RundownPlaylistId,
	SegmentId,
	StudioId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import {
	DBNotificationObj,
	DBNotificationTargetPartInstance,
	DBNotificationTargetType,
} from '@sofie-automation/corelib/dist/dataModel/Notifications'
import {
	PartNote,
	SegmentNote,
	UISegmentNote,
	UISegmentNoteId,
	getAutoNoteLocalId,
} from '@sofie-automation/corelib/dist/dataModel/Notes'
import { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import { DBPartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import { SegmentOrphanedReason } from '@sofie-automation/corelib/dist/dataModel/Segment'
import { clone, getRandomId, literal } from '@sofie-automation/corelib/dist/lib'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { DBSegment } from '@sofie-automation/corelib/dist/dataModel/Segment'
import { generateTranslation } from '@sofie-automation/corelib/dist/lib'
import { generateNotesForSegment } from '../generateNotesForSegment'
import { PartFields, PartInstanceFields, SegmentFields } from '../reactiveContentCache'

describe('generateNotesForSegment', () => {
	test('no notes', async () => {
		const playlistId = protectString<RundownPlaylistId>('playlist0')
		const nrcsName = 'some nrcs'
		const segment: Pick<DBSegment, SegmentFields> = {
			_id: protectString<SegmentId>('segment0'),
			_rank: 1,
			rundownId: protectString<RundownId>('rundown0'),
			name: 'A segment',
			notes: [],
			orphaned: undefined,
		}

		const notes = generateNotesForSegment(playlistId, segment, nrcsName, [], [], new Map())
		expect(notes).toHaveLength(0)
	})

	test('orphaned: deleted segment', async () => {
		const playlistId = protectString<RundownPlaylistId>('playlist0')
		const nrcsName = 'some nrcs'
		const segment: Pick<DBSegment, SegmentFields> = {
			_id: protectString<SegmentId>('segment0'),
			_rank: 1,
			rundownId: protectString<RundownId>('rundown0'),
			name: 'A segment',
			notes: [],
			orphaned: SegmentOrphanedReason.DELETED,
		}

		const notes = generateNotesForSegment(playlistId, segment, nrcsName, [], [], new Map())
		expect(notes).toEqual(
			literal<UISegmentNote[]>([
				{
					_id: protectString<UISegmentNoteId>('segment0_segment_orphaned'),
					source: 'core',
					note: {
						localId: 'segment_orphaned',
						display: [NoteDisplayTarget.NotificationCenter],
						message: generateTranslation('Segment no longer exists in {{nrcs}}', { nrcs: nrcsName }),
						origin: {
							name: segment.name,
							segmentId: segment._id,
							rundownId: segment.rundownId,
						},
						rank: segment._rank,
						type: NoteSeverity.WARNING,
					},
					playlistId: playlistId,
					rundownId: segment.rundownId,
					segmentId: segment._id,
				},
			])
		)
	})

	test('orphaned: hidden segment', async () => {
		const playlistId = protectString<RundownPlaylistId>('playlist0')
		const nrcsName = 'some nrcs'
		const segment: Pick<DBSegment, SegmentFields> = {
			_id: protectString<SegmentId>('segment0'),
			_rank: 1,
			rundownId: protectString<RundownId>('rundown0'),
			name: 'A segment',
			notes: [],
			orphaned: SegmentOrphanedReason.HIDDEN,
		}

		const notes = generateNotesForSegment(playlistId, segment, nrcsName, [], [], new Map())
		expect(notes).toEqual(
			literal<UISegmentNote[]>([
				{
					_id: protectString<UISegmentNoteId>('segment0_segment_orphaned'),
					source: 'core',
					note: {
						localId: 'segment_orphaned',
						display: [NoteDisplayTarget.NotificationCenter],
						message: generateTranslation('Segment was hidden in {{nrcs}}', { nrcs: nrcsName }),
						origin: {
							name: segment.name,
							segmentId: segment._id,
							rundownId: segment.rundownId,
						},
						rank: segment._rank,
						type: NoteSeverity.WARNING,
					},
					playlistId: playlistId,
					rundownId: segment.rundownId,
					segmentId: segment._id,
				},
			])
		)
	})

	test('segment has notes', async () => {
		const playlistId = protectString<RundownPlaylistId>('playlist0')
		const nrcsName = 'some nrcs'

		const note1 = literal<SegmentNote>({
			type: NoteSeverity.INFO,
			message: generateTranslation('some message', { arg1: 'abc', arg2: 123 }),
			localId: undefined,
			display: undefined,
			origin: {
				name: 'somewhere',
			},
		})
		const note2 = literal<SegmentNote>({
			type: NoteSeverity.ERROR,
			message: generateTranslation('a second', { arg1: 'abc', arg2: 123 }),
			localId: undefined,
			display: undefined,
			origin: {
				name: 'elsewhere',
			},
		})

		const segment: Pick<DBSegment, SegmentFields> = {
			_id: protectString<SegmentId>('segment0'),
			_rank: 1,
			rundownId: protectString<RundownId>('rundown0'),
			name: 'A segment',
			notes: [
				// Clone to avoid mutation issues
				clone(note1),
				clone(note2),
			],
			orphaned: undefined,
		}

		const notes = generateNotesForSegment(playlistId, segment, nrcsName, [], [], new Map())
		expect(notes).toEqual(
			literal<UISegmentNote[]>([
				{
					_id: protectString<UISegmentNoteId>(`segment0_note_segment:${getAutoNoteLocalId(note1.message)}`),
					source: 'ingest',
					note: {
						...note1,
						localId: getAutoNoteLocalId(note1.message),
						display: [NoteDisplayTarget.NotificationCenter],
						origin: {
							...note1.origin,
							segmentId: segment._id,
							rundownId: segment.rundownId,
						},
						rank: segment._rank,
					},
					playlistId: playlistId,
					rundownId: segment.rundownId,
					segmentId: segment._id,
				},
				{
					_id: protectString<UISegmentNoteId>(`segment0_note_segment:${getAutoNoteLocalId(note2.message)}`),
					source: 'ingest',
					note: {
						...note2,
						localId: getAutoNoteLocalId(note2.message),
						display: [NoteDisplayTarget.NotificationCenter],
						origin: {
							...note2.origin,
							segmentId: segment._id,
							rundownId: segment.rundownId,
						},
						rank: segment._rank,
					},
					playlistId: playlistId,
					rundownId: segment.rundownId,
					segmentId: segment._id,
				},
			])
		)
	})

	test('deleted partinstances', async () => {
		const playlistId = protectString<RundownPlaylistId>('playlist0')
		const nrcsName = 'some nrcs'

		const segment: Pick<DBSegment, SegmentFields> = {
			_id: protectString<SegmentId>('segment0'),
			_rank: 1,
			rundownId: protectString<RundownId>('rundown0'),
			name: 'A segment',
			notes: [],
			orphaned: undefined,
		}

		const partInstances: Pick<DBPartInstance, PartInstanceFields>[] = [
			{
				_id: getRandomId(),
				segmentId: segment._id,
				rundownId: segment.rundownId,
				orphaned: 'deleted',
				reset: false,
				takeCount: 0,
				part: {
					title: 'one',
				} as any,
			},
			{
				_id: getRandomId(),
				segmentId: segment._id,
				rundownId: segment.rundownId,
				orphaned: 'deleted',
				reset: false,
				takeCount: 0,
				part: {
					title: 'two',
				} as any,
			},
			{
				_id: getRandomId(),
				segmentId: segment._id,
				rundownId: segment.rundownId,
				orphaned: undefined,
				reset: false,
				takeCount: 0,
				part: {
					title: 'not orphaned',
				} as any,
			},
			{
				_id: getRandomId(),
				segmentId: segment._id,
				rundownId: segment.rundownId,
				orphaned: 'adlib-part',
				reset: false,
				takeCount: 0,
				part: {
					title: 'wrong orphaned',
				} as any,
			},
			{
				_id: getRandomId(),
				segmentId: segment._id,
				rundownId: segment.rundownId,
				orphaned: 'deleted',
				reset: true,
				takeCount: 0,
				part: {
					title: 'reset',
				} as any,
			},
		]

		const notes = generateNotesForSegment(playlistId, segment, nrcsName, [], partInstances, new Map())
		expect(notes).toEqual(
			literal<UISegmentNote[]>([
				{
					_id: protectString<UISegmentNoteId>('segment0_partinstances_deleted'),
					source: 'core',
					note: {
						localId: 'partinstances_deleted',
						display: [NoteDisplayTarget.NotificationCenter],
						type: NoteSeverity.WARNING,
						message: generateTranslation('The following parts no longer exist in {{nrcs}}: {{partNames}}', {
							nrcs: nrcsName,
							partNames: ['one', 'two'].join(', '),
						}),
						rank: segment._rank,
						origin: {
							segmentId: segment._id,
							rundownId: segment.rundownId,
							name: segment.name,
						},
					},
					playlistId: playlistId,
					rundownId: segment.rundownId,
					segmentId: segment._id,
				},
			])
		)
	})

	test('deleted partinstances with orphaned segment', async () => {
		const playlistId = protectString<RundownPlaylistId>('playlist0')
		const nrcsName = 'some nrcs'

		const segment: Pick<DBSegment, SegmentFields> = {
			_id: protectString<SegmentId>('segment0'),
			_rank: 1,
			rundownId: protectString<RundownId>('rundown0'),
			name: 'A segment',
			notes: [],
			orphaned: SegmentOrphanedReason.DELETED,
		}

		const partInstances: Pick<DBPartInstance, PartInstanceFields>[] = [
			{
				_id: getRandomId(),
				segmentId: segment._id,
				rundownId: segment.rundownId,
				orphaned: 'deleted',
				reset: false,
				takeCount: 0,
				part: {
					title: 'one',
				} as any,
			},
		]

		const notes = generateNotesForSegment(playlistId, segment, nrcsName, [], partInstances, new Map())
		expect(notes).toHaveLength(1)
		expect(notes[0]._id).toBe('segment0_segment_orphaned')
	})

	test('good part has no notes', async () => {
		const playlistId = protectString<RundownPlaylistId>('playlist0')
		const nrcsName = 'some nrcs'

		const segment: Pick<DBSegment, SegmentFields> = {
			_id: protectString<SegmentId>('segment0'),
			_rank: 1,
			rundownId: protectString<RundownId>('rundown0'),
			name: 'A segment',
			notes: [],
			orphaned: undefined,
		}

		const parts: Pick<DBPart, PartFields>[] = [
			{
				_id: getRandomId(),
				_rank: 6,
				segmentId: segment._id,
				rundownId: segment.rundownId,
				notes: [],
				title: 'one',
				invalid: false,
				invalidReason: undefined,
			},
		]

		const notes = generateNotesForSegment(playlistId, segment, nrcsName, parts, [], new Map())
		expect(notes).toHaveLength(0)
	})

	test('part is invalid, with no reason', async () => {
		const playlistId = protectString<RundownPlaylistId>('playlist0')
		const nrcsName = 'some nrcs'

		const segment: Pick<DBSegment, SegmentFields> = {
			_id: protectString<SegmentId>('segment0'),
			_rank: 1,
			rundownId: protectString<RundownId>('rundown0'),
			name: 'A segment',
			notes: [],
			orphaned: undefined,
		}

		const parts: Pick<DBPart, PartFields>[] = [
			{
				_id: getRandomId(),
				_rank: 6,
				segmentId: segment._id,
				rundownId: segment.rundownId,
				notes: [],
				title: 'one',
				invalid: true,
				invalidReason: undefined,
			},
		]

		const notes = generateNotesForSegment(playlistId, segment, nrcsName, parts, [], new Map())
		expect(notes).toHaveLength(0)
	})

	test('part is invalid, with a reason', async () => {
		const playlistId = protectString<RundownPlaylistId>('playlist0')
		const nrcsName = 'some nrcs'

		const segment: Pick<DBSegment, SegmentFields> = {
			_id: protectString<SegmentId>('segment0'),
			_rank: 1,
			rundownId: protectString<RundownId>('rundown0'),
			name: 'A segment',
			notes: [],
			orphaned: undefined,
		}

		const part0: Pick<DBPart, PartFields> = {
			_id: protectString<PartId>('part0'),
			_rank: 6,
			segmentId: segment._id,
			rundownId: segment.rundownId,
			notes: [],
			title: 'one',
			invalid: true,
			invalidReason: {
				message: generateTranslation('some reason'),
				severity: NoteSeverity.INFO,
			},
		}

		const notes = generateNotesForSegment(playlistId, segment, nrcsName, [part0], [], new Map())
		expect(notes).toEqual(
			literal<UISegmentNote[]>([
				{
					_id: protectString<UISegmentNoteId>('segment0_part_part0_invalid'),
					source: 'core',
					partRank: part0._rank,
					note: {
						localId: 'part_part0_invalid',
						display: [NoteDisplayTarget.NotificationCenter],
						type: NoteSeverity.INFO,
						message: generateTranslation('some reason'),
						rank: segment._rank,
						origin: {
							segmentId: segment._id,
							rundownId: segment.rundownId,
							name: part0.title,
							partId: part0._id,
							segmentName: segment.name,
						},
					},
					playlistId: playlistId,
					rundownId: segment.rundownId,
					segmentId: segment._id,
				},
			])
		)
	})

	test('part has notes', async () => {
		const playlistId = protectString<RundownPlaylistId>('playlist0')
		const nrcsName = 'some nrcs'

		const segment: Pick<DBSegment, SegmentFields> = {
			_id: protectString<SegmentId>('segment0'),
			_rank: 1,
			rundownId: protectString<RundownId>('rundown0'),
			name: 'A segment',
			notes: [],
			orphaned: undefined,
		}

		const note1 = literal<PartNote>({
			type: NoteSeverity.INFO,
			message: generateTranslation('some message', { arg1: 'abc', arg2: 123 }),
			localId: undefined,
			display: undefined,
			origin: {
				name: 'somewhere',
			},
		})
		const note2 = literal<PartNote>({
			type: NoteSeverity.ERROR,
			message: generateTranslation('a second', { arg1: 'abc', arg2: 123 }),
			localId: undefined,
			display: undefined,
			origin: {
				name: 'elsewhere',
			},
		})

		const part0: Pick<DBPart, PartFields> = {
			_id: protectString<PartId>('part0'),
			_rank: 6,
			segmentId: segment._id,
			rundownId: segment.rundownId,
			notes: [
				// Clone to avoid mutation issues
				clone(note1),
				clone(note2),
			],
			title: 'one',
			invalid: false,
			invalidReason: undefined,
		}

		const notes = generateNotesForSegment(playlistId, segment, nrcsName, [part0], [], new Map())
		expect(notes).toEqual(
			literal<UISegmentNote[]>([
				{
					_id: protectString<UISegmentNoteId>(`segment0_note_part0:${getAutoNoteLocalId(note1.message)}`),
					source: 'ingest',
					partRank: part0._rank,
					note: {
						...note1,
						localId: getAutoNoteLocalId(note1.message),
						display: [NoteDisplayTarget.NotificationCenter],
						rank: segment._rank,
						origin: {
							...note1.origin,
							segmentId: segment._id,
							rundownId: segment.rundownId,
							partId: part0._id,
							segmentName: segment.name,
						},
					},
					playlistId: playlistId,
					rundownId: segment.rundownId,
					segmentId: segment._id,
				},
				{
					_id: protectString<UISegmentNoteId>(`segment0_note_part0:${getAutoNoteLocalId(note2.message)}`),
					source: 'ingest',
					partRank: part0._rank,
					note: {
						...note2,
						localId: getAutoNoteLocalId(note2.message),
						display: [NoteDisplayTarget.NotificationCenter],
						rank: segment._rank,
						origin: {
							...note2.origin,
							segmentId: segment._id,
							rundownId: segment.rundownId,
							partId: part0._id,
							segmentName: segment.name,
						},
					},
					playlistId: playlistId,
					rundownId: segment.rundownId,
					segmentId: segment._id,
				},
			])
		)
	})

	test('partInstance with runtime invalidReason', async () => {
		const playlistId = protectString<RundownPlaylistId>('playlist0')
		const nrcsName = 'some nrcs'

		const segment: Pick<DBSegment, SegmentFields> = {
			_id: protectString<SegmentId>('segment0'),
			_rank: 1,
			rundownId: protectString<RundownId>('rundown0'),
			name: 'A segment',
			notes: [],
			orphaned: undefined,
		}

		const partInstance0: Pick<DBPartInstance, PartInstanceFields> = {
			_id: protectString<PartInstanceId>('instance0'),
			segmentId: segment._id,
			rundownId: segment.rundownId,
			orphaned: undefined,
			reset: false,
			takeCount: 0,
			invalidReason: {
				message: generateTranslation('Runtime error occurred'),
				severity: NoteSeverity.ERROR,
			},
			part: {
				_id: protectString<PartId>('part0'),
				title: 'Test Part',
			} as any,
		}

		const notes = generateNotesForSegment(playlistId, segment, nrcsName, [], [partInstance0], new Map())
		expect(notes).toEqual(
			literal<UISegmentNote[]>([
				{
					_id: protectString<UISegmentNoteId>('segment0_partinstance_instance0_invalid_runtime'),
					source: 'core',
					note: {
						localId: 'partinstance_instance0_invalid_runtime',
						display: [NoteDisplayTarget.NotificationCenter],
						type: NoteSeverity.ERROR,
						message: partInstance0.invalidReason!.message,
						rank: segment._rank,
						origin: {
							segmentId: segment._id,
							rundownId: segment.rundownId,
							name: partInstance0.part.title,
							partId: partInstance0.part._id,
							partInstanceId: partInstance0._id,
							segmentName: segment.name,
						},
					},
					playlistId: playlistId,
					rundownId: segment.rundownId,
					segmentId: segment._id,
				},
			])
		)
	})

	test('partInstance with runtime invalidReason but reset - no note', async () => {
		const playlistId = protectString<RundownPlaylistId>('playlist0')
		const nrcsName = 'some nrcs'

		const segment: Pick<DBSegment, SegmentFields> = {
			_id: protectString<SegmentId>('segment0'),
			_rank: 1,
			rundownId: protectString<RundownId>('rundown0'),
			name: 'A segment',
			notes: [],
			orphaned: undefined,
		}

		const partInstance0: Pick<DBPartInstance, PartInstanceFields> = {
			_id: protectString<PartInstanceId>('instance0'),
			segmentId: segment._id,
			rundownId: segment.rundownId,
			orphaned: undefined,
			reset: true,
			takeCount: 0,
			invalidReason: {
				message: generateTranslation('Runtime error occurred'),
				severity: NoteSeverity.ERROR,
			},
			part: {
				_id: protectString<PartId>('part0'),
				title: 'Test Part',
			} as any,
		}

		const notes = generateNotesForSegment(playlistId, segment, nrcsName, [], [partInstance0], new Map())
		expect(notes).toHaveLength(0)
	})

	test('partInstance without invalidReason - no note', async () => {
		const playlistId = protectString<RundownPlaylistId>('playlist0')
		const nrcsName = 'some nrcs'

		const segment: Pick<DBSegment, SegmentFields> = {
			_id: protectString<SegmentId>('segment0'),
			_rank: 1,
			rundownId: protectString<RundownId>('rundown0'),
			name: 'A segment',
			notes: [],
			orphaned: undefined,
		}

		const partInstance0: Pick<DBPartInstance, PartInstanceFields> = {
			_id: protectString<PartInstanceId>('instance0'),
			segmentId: segment._id,
			rundownId: segment.rundownId,
			orphaned: undefined,
			reset: false,
			takeCount: 0,
			invalidReason: undefined,
			part: {
				_id: protectString<PartId>('part0'),
				title: 'Test Part',
			} as any,
		}

		const notes = generateNotesForSegment(playlistId, segment, nrcsName, [], [partInstance0], new Map())
		expect(notes).toHaveLength(0)
	})
})

describe('generateNotesForSegment overrides', () => {
	const playlistId = protectString<RundownPlaylistId>('playlist0')
	const nrcsName = 'some nrcs'
	const studioId = protectString<StudioId>('studio0')

	const segment: Pick<DBSegment, SegmentFields> = {
		_id: protectString<SegmentId>('segment0'),
		_rank: 1,
		rundownId: protectString<RundownId>('rundown0'),
		name: 'A segment',
		notes: [
			{
				type: NoteSeverity.WARNING,
				message: generateTranslation('segment shared'),
				localId: 'shared',
				display: undefined,
				origin: { name: '' },
			},
			{
				type: NoteSeverity.INFO,
				message: generateTranslation('header'),
				localId: 'header',
				display: [NoteDisplayTarget.SegmentHeader],
				origin: { name: '' },
			},
		],
		orphaned: undefined,
	}

	const dupMessage = generateTranslation('duplicate')

	const part0: Pick<DBPart, PartFields> = {
		_id: protectString<PartId>('part0'),
		_rank: 1,
		segmentId: segment._id,
		rundownId: segment.rundownId,
		notes: [
			{
				type: NoteSeverity.ERROR,
				message: generateTranslation('part shared'),
				localId: 'shared',
				display: undefined,
				origin: { name: '' },
			},
			{
				type: NoteSeverity.WARNING,
				message: dupMessage,
				localId: getAutoNoteLocalId(dupMessage),
				display: undefined,
				origin: { name: '' },
			},
		],
		title: 'one',
		invalid: false,
		invalidReason: undefined,
	}
	const part1: Pick<DBPart, PartFields> = {
		_id: protectString<PartId>('part1'),
		_rank: 2,
		segmentId: segment._id,
		rundownId: segment.rundownId,
		notes: [
			// No localId, as stored before localIds were introduced
			{
				type: NoteSeverity.WARNING,
				message: dupMessage,
				localId: undefined,
				display: undefined,
				origin: { name: '' },
			},
		],
		title: 'two',
		invalid: false,
		invalidReason: undefined,
	}

	function createPartInstance(id: string, part: Pick<DBPart, PartFields>, takeCount: number, reset = false) {
		return literal<Pick<DBPartInstance, PartInstanceFields>>({
			_id: protectString<PartInstanceId>(id),
			segmentId: segment._id,
			rundownId: segment.rundownId,
			orphaned: undefined,
			reset,
			takeCount,
			invalidReason: undefined,
			part: { _id: part._id, _rank: part._rank, title: part.title } as any,
		})
	}
	const partInstance0 = createPartInstance('instance0', part0, 1)
	const partInstance1 = createPartInstance('instance1', part1, 2)

	function createNotification(
		partInstance: Pick<DBPartInstance, '_id'>,
		localId: string,
		modified: number,
		content: { severity: NoteSeverity; message: string; display?: NoteDisplayTarget[] } | 'cleared'
	): DBNotificationObj {
		const base = {
			_id: protectString<NotificationId>(`${partInstance._id}_${localId}_${modified}`),
			category: `playout:${playlistId}:partInstanceNotes:${partInstance._id}`,
			localId,
			relatedTo: {
				type: DBNotificationTargetType.PARTINSTANCE,
				studioId,
				rundownId: segment.rundownId,
				partInstanceId: partInstance._id,
			},
			created: modified,
			modified,
		} as const
		return content === 'cleared'
			? { ...base, cleared: true }
			: {
					...base,
					severity: content.severity,
					message: generateTranslation(content.message),
					display: content.display,
				}
	}

	function generate(
		partInstances: Pick<DBPartInstance, PartInstanceFields>[],
		notifications: DBNotificationObj[]
	): UISegmentNote[] {
		const byPartInstance = new Map<PartInstanceId, DBNotificationObj[]>()
		for (const notification of notifications) {
			const partInstanceId = (notification.relatedTo as DBNotificationTargetPartInstance).partInstanceId
			byPartInstance.set(partInstanceId, [...(byPartInstance.get(partInstanceId) ?? []), notification])
		}
		return generateNotesForSegment(
			playlistId,
			segment,
			nrcsName,
			[part1, part0], // Out of order, to check sorting
			partInstances,
			byPartInstance
		)
	}

	function summarise(notes: UISegmentNote[]) {
		return notes
			.map((n) => ({
				localId: n.note.localId,
				key: n.note.message.key,
				source: n.source,
				partId: n.note.origin.partId,
				display: n.note.display,
			}))
			.sort((a, b) => `${a.localId}${a.partId}`.localeCompare(`${b.localId}${b.partId}`))
	}

	test('ingest only: the last note wins, and auto notes are per part', () => {
		expect(summarise(generate([], []))).toEqual([
			{
				localId: getAutoNoteLocalId(dupMessage),
				key: 'duplicate',
				source: 'ingest',
				partId: part0._id,
				display: [NoteDisplayTarget.NotificationCenter],
			},
			{
				localId: getAutoNoteLocalId(dupMessage),
				key: 'duplicate',
				source: 'ingest',
				partId: part1._id,
				display: [NoteDisplayTarget.NotificationCenter],
			},
			{
				localId: 'header',
				key: 'header',
				source: 'ingest',
				partId: undefined,
				display: [NoteDisplayTarget.SegmentHeader],
			},
			{
				localId: 'shared',
				key: 'part shared',
				source: 'ingest',
				partId: part0._id,
				display: [NoteDisplayTarget.NotificationCenter],
			},
		])
	})

	test('playout replaces ingest, from any part in the segment', () => {
		const notes = generate(
			[partInstance1],
			[
				createNotification(partInstance1, 'header', 10, {
					severity: NoteSeverity.INFO,
					message: 'new header',
					display: [NoteDisplayTarget.SegmentHeader],
				}),
			]
		)

		const header = notes.find((n) => n.note.localId === 'header')
		expect(header).toEqual(
			literal<UISegmentNote>({
				_id: protectString<UISegmentNoteId>('segment0_note_id:header'),
				playlistId,
				rundownId: segment.rundownId,
				segmentId: segment._id,
				source: 'playout',
				partRank: part1._rank,
				created: 10,
				modified: 10,
				note: {
					type: NoteSeverity.INFO,
					message: generateTranslation('new header'),
					localId: 'header',
					display: [NoteDisplayTarget.SegmentHeader],
					rank: segment._rank,
					origin: {
						segmentId: segment._id,
						partId: part1._id,
						partInstanceId: partInstance1._id,
						rundownId: segment.rundownId,
						segmentName: segment.name,
						name: part1.title,
					},
				},
			})
		)
		expect(notes.filter((n) => n.note.localId === 'header')).toHaveLength(1)
	})

	test('the most recently modified playout note wins, even from an earlier PartInstance', () => {
		for (const [newer, older] of [
			[partInstance1, partInstance0],
			[partInstance0, partInstance1],
		]) {
			const notes = generate(
				[partInstance0, partInstance1],
				[
					createNotification(older, 'shared', 10, { severity: NoteSeverity.ERROR, message: 'older' }),
					createNotification(newer, 'shared', 20, { severity: NoteSeverity.INFO, message: 'newer' }),
				]
			)
			expect(notes.filter((n) => n.note.localId === 'shared').map((n) => n.note.message.key)).toEqual(['newer'])
		}
	})

	test('between playout notes modified together, the latest PartInstance wins', () => {
		// The later PartInstance has the lower id, so the id tie-breaker alone would pick the other
		const laterPartInstance = createPartInstance('a-later', part1, 3)
		for (const notifications of [
			[
				createNotification(partInstance0, 'shared', 10, { severity: NoteSeverity.ERROR, message: 'earlier' }),
				createNotification(laterPartInstance, 'shared', 10, { severity: NoteSeverity.INFO, message: 'later' }),
			],
			[
				createNotification(laterPartInstance, 'shared', 10, { severity: NoteSeverity.INFO, message: 'later' }),
				createNotification(partInstance0, 'shared', 10, { severity: NoteSeverity.ERROR, message: 'earlier' }),
			],
		]) {
			const notes = generate([partInstance0, laterPartInstance], notifications)
			expect(notes.filter((n) => n.note.localId === 'shared').map((n) => n.note.message.key)).toEqual(['later'])
		}
	})

	test('a notification from core, such as an onTake error, is never replaced', () => {
		const onTakeError = createNotification(partInstance0, 'core:onTakeError', 10, {
			severity: NoteSeverity.ERROR,
			message: 'take error',
		})
		const notes = generate(
			[partInstance0],
			[onTakeError, createNotification(partInstance0, 'core:onTakeError', 20, 'cleared')]
		)
		expect(
			notes.filter((n) => n.note.localId === 'core:onTakeError').map((n) => [n.source, n.note.message.key])
		).toEqual([['core', 'take error']])
	})

	test('notes generated by core are never replaced', () => {
		const invalidPart0 = {
			...part0,
			invalid: true,
			invalidReason: { message: dupMessage },
		}
		const notes = generateNotesForSegment(
			playlistId,
			segment,
			nrcsName,
			[invalidPart0, part1],
			[partInstance0],
			new Map([
				[
					partInstance0._id,
					[
						createNotification(partInstance0, getAutoNoteLocalId(dupMessage), 10, 'cleared'),
						createNotification(partInstance0, `part_${part0._id}_invalid`, 10, 'cleared'),
					],
				],
			])
		)
		expect(notes.filter((n) => n.source === 'core').map((n) => n.note.message)).toEqual([dupMessage])
	})

	test('a suppression hides the note', () => {
		const notes = generate([partInstance0], [createNotification(partInstance0, 'shared', 10, 'cleared')])
		expect(notes.filter((n) => n.note.localId === 'shared')).toHaveLength(0)
		expect(notes.filter((n) => n.note.localId === 'header')).toHaveLength(1)
	})

	test('a newer note replaces a suppression', () => {
		const notes = generate(
			[partInstance0, partInstance1],
			[
				createNotification(partInstance0, 'shared', 10, 'cleared'),
				createNotification(partInstance1, 'shared', 20, { severity: NoteSeverity.INFO, message: 'back' }),
			]
		)
		expect(notes.filter((n) => n.note.localId === 'shared').map((n) => n.note.message.key)).toEqual(['back'])
	})

	test('an auto playout note replaces the same message on the same part only', () => {
		const notes = generate(
			[partInstance0],
			[
				createNotification(partInstance0, getAutoNoteLocalId(dupMessage), 10, {
					severity: NoteSeverity.ERROR,
					message: 'duplicate',
				}),
			]
		)
		expect(
			summarise(notes)
				.filter((n) => n.key === 'duplicate')
				.map((n) => [n.partId, n.source])
		).toEqual([
			[part0._id, 'playout'],
			[part1._id, 'ingest'],
		])
	})

	test('an auto playout note replaces an ingest note stored before localIds were introduced', () => {
		// Stored messages have been wrapped with namespaces, but the localId of a playout note is generated before that
		const legacyPart: Pick<DBPart, PartFields> = {
			...part1,
			notes: [
				{
					type: NoteSeverity.WARNING,
					message: { key: 'duplicate', args: { a: 1 }, namespaces: ['blueprint_a'] },
					localId: undefined,
					display: undefined,
					origin: { name: '' },
				},
			],
		}
		const notes = generateNotesForSegment(
			playlistId,
			{ ...segment, notes: [] },
			nrcsName,
			[legacyPart],
			[partInstance1],
			new Map([
				[
					partInstance1._id,
					[
						createNotification(
							partInstance1,
							getAutoNoteLocalId({ key: 'duplicate', args: { a: 1 } }),
							10,
							{ severity: NoteSeverity.ERROR, message: 'duplicate' }
						),
					],
				],
			])
		)
		expect(notes.map((n) => n.source)).toEqual(['playout'])
	})

	test('notifications for a reset PartInstance are ignored', () => {
		const notes = generate(
			[createPartInstance('instance0', part0, 1, true)],
			[createNotification(partInstance0, 'shared', 10, 'cleared')]
		)
		expect(notes.filter((n) => n.note.localId === 'shared')).toHaveLength(1)
	})

	test('notifications for a PartInstance not in the segment are ignored', () => {
		const notes = generate([], [createNotification(partInstance0, 'shared', 10, 'cleared')])
		expect(notes.filter((n) => n.note.localId === 'shared')).toHaveLength(1)
	})
})
