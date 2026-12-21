import { describe, it, expect, vi } from 'vitest'
import { type IBlueprintNote, NoteDisplayTarget, NoteSeverity } from '@sofie-automation/blueprints-integration'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import type { BlueprintId, PartInstanceId, RundownId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { INotificationsModel } from '../NotificationsModel.js'
import type { PlayoutModel } from '../../playout/model/PlayoutModel.js'
import { PlayoutPartInstanceNotesHelper } from '../partInstanceNotes.js'
import { convertBlueprintNote } from '../util.js'
import { getAutoNoteLocalId } from '@sofie-automation/corelib/dist/dataModel/Notes'

function createMockModel(current: string | null, next: string | null) {
	const model = {
		setNotification: vi.fn(),
		clearNotification: vi.fn(),
		clearAllNotifications: vi.fn(),
		getAllNotifications: vi.fn(),
		currentPartInstance: current
			? {
					partInstance: {
						_id: protectString<PartInstanceId>(current),
						rundownId: protectString<RundownId>('rundown0'),
					},
				}
			: null,
		nextPartInstance: next
			? {
					partInstance: {
						_id: protectString<PartInstanceId>(next),
						rundownId: protectString<RundownId>('rundown0'),
					},
				}
			: null,
	} satisfies INotificationsModel & Record<string, unknown>

	return model
}

const blueprintId = protectString<BlueprintId>('blueprint0')

describe('convertBlueprintNote', () => {
	it('converts a note', () => {
		expect(
			convertBlueprintNote({
				localId: 'abc',
				severity: NoteSeverity.WARNING,
				message: { key: 'hello {{name}}', args: { name: 'world' } },
				display: [NoteDisplayTarget.SegmentHeader],
			})
		).toEqual({
			type: NoteSeverity.WARNING,
			message: { key: 'hello {{name}}', args: { name: 'world' } },
			localId: 'abc',
			display: [NoteDisplayTarget.SegmentHeader],
		})
	})

	it('treats a null or missing localId as none', () => {
		expect(convertBlueprintNote({ localId: null, severity: NoteSeverity.INFO, message: { key: 'a' } })).toEqual({
			type: NoteSeverity.INFO,
			message: { key: 'a' },
			localId: undefined,
			display: undefined,
		})
		expect(
			convertBlueprintNote({ severity: NoteSeverity.INFO, message: { key: 'a' } } as unknown as IBlueprintNote)
				.localId
		).toBeUndefined()
	})

	it('rejects a reserved localId', () => {
		expect(() =>
			convertBlueprintNote({ localId: 'auto:abc', severity: NoteSeverity.INFO, message: { key: 'a' } })
		).toThrow(/reserved/)
	})

	it('rejects an empty localId', () => {
		expect(() => convertBlueprintNote({ localId: '', severity: NoteSeverity.INFO, message: { key: 'a' } })).toThrow(
			/non-empty/
		)
	})

	it('generates distinct auto localIds per message', () => {
		expect(getAutoNoteLocalId({ key: 'a' })).not.toEqual(getAutoNoteLocalId({ key: 'b' }))
		expect(getAutoNoteLocalId({ key: 'a' })).toEqual(getAutoNoteLocalId({ key: 'a' }))
		expect(getAutoNoteLocalId({ key: 'a' })).toMatch(/^auto:/)
	})
})

describe('PlayoutPartInstanceNotesHelper', () => {
	const note = convertBlueprintNote({
		localId: 'note0',
		severity: NoteSeverity.ERROR,
		message: { key: 'test' },
		display: [NoteDisplayTarget.SegmentHeader],
	})

	it('sets a note on the default PartInstance', () => {
		const model = createMockModel('current0', 'next0')
		const helper = new PlayoutPartInstanceNotesHelper(model as unknown as PlayoutModel, blueprintId, 'next')

		helper.setNote(note, undefined)

		expect(model.setNotification).toHaveBeenCalledTimes(1)
		expect(model.setNotification).toHaveBeenCalledWith('partInstanceNotes:next0', {
			id: 'note0',
			severity: NoteSeverity.ERROR,
			message: { key: 'test', namespaces: ['blueprint_blueprint0'] },
			display: [NoteDisplayTarget.SegmentHeader],
			relatedTo: {
				type: 'partInstance',
				rundownId: 'rundown0',
				partInstanceId: 'next0',
			},
		})
	})

	it('respects the part parameter', () => {
		const model = createMockModel('current0', 'next0')
		const helper = new PlayoutPartInstanceNotesHelper(model as unknown as PlayoutModel, blueprintId, 'next')

		helper.setNote(note, 'current')

		expect(model.setNotification).toHaveBeenCalledWith(
			'partInstanceNotes:current0',
			expect.objectContaining({ id: 'note0' })
		)
	})

	it('currentOrNext falls back to next', () => {
		const withCurrent = createMockModel('current0', 'next0')
		new PlayoutPartInstanceNotesHelper(
			withCurrent as unknown as PlayoutModel,
			blueprintId,
			'currentOrNext'
		).suppressNote('note0', undefined)
		expect(withCurrent.setNotification).toHaveBeenCalledWith('partInstanceNotes:current0', {
			id: 'note0',
			cleared: true,
			relatedTo: { type: 'partInstance', rundownId: 'rundown0', partInstanceId: 'current0' },
		})

		const withoutCurrent = createMockModel(null, 'next0')
		new PlayoutPartInstanceNotesHelper(
			withoutCurrent as unknown as PlayoutModel,
			blueprintId,
			'currentOrNext'
		).suppressNote('note0', undefined)
		expect(withoutCurrent.setNotification).toHaveBeenCalledWith(
			'partInstanceNotes:next0',
			expect.objectContaining({ cleared: true })
		)
	})

	it('removes a note', () => {
		const model = createMockModel('current0', 'next0')
		const helper = new PlayoutPartInstanceNotesHelper(model as unknown as PlayoutModel, blueprintId, 'next')

		helper.removeNote('note0', undefined)

		expect(model.clearNotification).toHaveBeenCalledWith('partInstanceNotes:next0', 'note0')
		expect(model.setNotification).not.toHaveBeenCalled()
	})

	it('throws when there is no PartInstance', () => {
		const model = createMockModel(null, null)
		const helper = new PlayoutPartInstanceNotesHelper(
			model as unknown as PlayoutModel,
			blueprintId,
			'currentOrNext'
		)

		expect(() => helper.setNote(note, undefined)).toThrow(/No currentOrNext PartInstance/)
		expect(() => helper.suppressNote('note0', 'next')).toThrow(/No next PartInstance/)
	})

	it('rejects a reserved localId', () => {
		const model = createMockModel('current0', 'next0')
		const helper = new PlayoutPartInstanceNotesHelper(model as unknown as PlayoutModel, blueprintId, 'next')

		expect(() => helper.suppressNote('auto:abc', undefined)).toThrow(/reserved/)
		expect(() => helper.removeNote('auto:abc', undefined)).toThrow(/reserved/)
	})
})
