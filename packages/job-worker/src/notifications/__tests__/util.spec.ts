import { describe, test, expect } from 'vitest'
import { NoteSeverity } from '@sofie-automation/blueprints-integration'
import type { INoteBase } from '@sofie-automation/corelib/dist/dataModel/Notes'
import { addNoteReplacingLocalId, validateBlueprintNoteLocalId } from '../util.js'

describe('addNoteReplacingLocalId', () => {
	function note(key: string, localId?: string): INoteBase {
		return { type: NoteSeverity.INFO, message: { key }, localId, display: undefined }
	}

	test('a note with the same localId replaces the earlier one', () => {
		const notes: INoteBase[] = []
		addNoteReplacingLocalId(notes, note('Missing', 'status'))
		addNoteReplacingLocalId(notes, note('Other', 'other'))
		addNoteReplacingLocalId(notes, note('Ready', 'status'))

		expect(notes.map((n) => n.message.key)).toEqual(['Other', 'Ready'])
	})

	test('notes without a localId are all kept', () => {
		const notes: INoteBase[] = []
		addNoteReplacingLocalId(notes, note('Same'))
		addNoteReplacingLocalId(notes, note('Same'))

		expect(notes).toHaveLength(2)
	})
})

describe('validateBlueprintNoteLocalId', () => {
	test('accepts an id', () => {
		expect(validateBlueprintNoteLocalId('missing-graphic')).toBe('missing-graphic')
	})

	test.each(['', 'auto:abc', 'core:onTakeError'])('rejects %j', (localId) => {
		expect(() => validateBlueprintNoteLocalId(localId)).toThrow()
	})
})
