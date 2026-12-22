import { describe, test, expect, vi } from 'vitest'
import { logger } from '../../../logging'
import { createKoaApp, handleKoaError } from '../koa'

describe('Koa error handler', () => {
	test('ignores ERR_STREAM_PREMATURE_CLOSE and logs genuine server errors', () => {
		const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => logger)
		const debugSpy = vi.spyOn(logger, 'debug').mockImplementation(() => logger)

		try {
			const prematureCloseError = Object.assign(new Error('Premature close'), {
				code: 'ERR_STREAM_PREMATURE_CLOSE',
			})
			handleKoaError(prematureCloseError)
			expect(errorSpy).not.toHaveBeenCalled()
			expect(debugSpy).toHaveBeenCalledWith('HTTP client closed stream early: ERR_STREAM_PREMATURE_CLOSE')

			const exposedError = Object.assign(new Error('Bad Request'), { expose: true, status: 400 })
			handleKoaError(exposedError)
			expect(errorSpy).not.toHaveBeenCalled()

			const app = createKoaApp()
			app.emit('error', new Error('Unexpected failure'))
			expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('HTTP server error:'))
		} finally {
			errorSpy.mockRestore()
			debugSpy.mockRestore()
		}
	})
})
