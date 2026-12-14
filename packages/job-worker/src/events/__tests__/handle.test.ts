import { describe, test, expect, vi } from 'vitest'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { setupDefaultJobEnvironment } from '../../__mocks__/context.js'
import { logger } from '../../logging.js'
import { handlePartInstanceTimings } from '../handle.js'

describe('handlePartInstanceTimings', () => {
	test('logs warning instead of error when PartInstance was removed before debounced event ran', async () => {
		const context = setupDefaultJobEnvironment()
		const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => logger)
		const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => logger)

		try {
			await handlePartInstanceTimings(context, {
				playlistId: protectString('playlist_1'),
				partInstanceId: protectString('missing_part_instance'),
			})

			expect(errorSpy).not.toHaveBeenCalled()
			expect(warnSpy).toHaveBeenCalledWith(
				expect.stringContaining('PartInstance "missing_part_instance" not found')
			)
		} finally {
			errorSpy.mockRestore()
			warnSpy.mockRestore()
		}
	})
})
