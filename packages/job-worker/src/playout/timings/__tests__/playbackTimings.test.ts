import { describe, test, expect, afterEach, vi } from 'vitest'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import {
	PartInstanceId,
	PieceInstanceId,
	RundownPlaylistActivationId,
	RundownPlaylistId,
} from '@sofie-automation/corelib/dist/dataModel/Ids'
import { logger } from '../../../logging.js'
import { getCurrentTime } from '../../../lib/index.js'
import { RESET_IGNORE_ERRORS } from '../../constants.js'
import { onPartPlaybackStarted, onPartPlaybackStopped } from '../partPlayback.js'
import { onPiecePlaybackStarted, onPiecePlaybackStopped } from '../piecePlayback.js'
import type { JobContext } from '../../../jobs/index.js'
import type { PlayoutModel } from '../../model/PlayoutModel.js'
import type { PlayoutPartInstanceModel } from '../../model/PlayoutPartInstanceModel.js'

describe('playback timings missing instances', () => {
	const playlistId = protectString<RundownPlaylistId>('playlist_1')
	const activationId = protectString<RundownPlaylistActivationId>('activation_1')
	const partInstanceId = protectString<PartInstanceId>('part_inst_1')
	const pieceInstanceId = protectString<PieceInstanceId>('piece_inst_1')
	const context = {} as unknown as JobContext

	function makePlayoutModel(options: { resetTime?: number; partExists?: boolean }): PlayoutModel {
		const partInstanceModel = options.partExists
			? ({
					getPieceInstance: () => undefined,
				} as unknown as PlayoutPartInstanceModel)
			: undefined

		return {
			playlistId,
			playlist: {
				_id: playlistId,
				activationId,
				resetTime: options.resetTime,
			},
			getPartInstance: () => partInstanceModel,
		} as unknown as PlayoutModel
	}

	afterEach(() => {
		vi.restoreAllMocks()
	})

	test('onPartPlaybackStopped ignores missing PartInstance right after reset and warns later', () => {
		const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => undefined)
		const now = getCurrentTime()

		const recentResetModel = makePlayoutModel({ resetTime: now - 100 })
		expect(() =>
			onPartPlaybackStopped(context, recentResetModel, {
				partInstanceId,
				stoppedPlayback: now,
			})
		).not.toThrow()
		expect(warnSpy).not.toHaveBeenCalled()

		const oldResetModel = makePlayoutModel({ resetTime: now - RESET_IGNORE_ERRORS - 1000 })
		expect(() =>
			onPartPlaybackStopped(context, oldResetModel, {
				partInstanceId,
				stoppedPlayback: now,
			})
		).not.toThrow()
		expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining(`PartInstance "${partInstanceId}"`))
	})

	test('onPartPlaybackStarted ignores missing PartInstance right after reset and warns later', async () => {
		const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => undefined)
		const now = getCurrentTime()

		const recentResetModel = makePlayoutModel({ resetTime: now - 100 })
		await onPartPlaybackStarted(context, recentResetModel, {
			partInstanceId,
			startedPlayback: now,
		})
		expect(warnSpy).not.toHaveBeenCalled()

		const oldResetModel = makePlayoutModel({ resetTime: now - RESET_IGNORE_ERRORS - 1000 })
		await onPartPlaybackStarted(context, oldResetModel, {
			partInstanceId,
			startedPlayback: now,
		})
		expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining(`PartInstance "${partInstanceId}"`))
	})

	test('onPiecePlaybackStarted and onPiecePlaybackStopped log pieceInstanceId and respect reset window', () => {
		const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => undefined)
		const now = getCurrentTime()

		const recentResetModel = makePlayoutModel({ resetTime: now - 100, partExists: true })
		onPiecePlaybackStarted(context, recentResetModel, {
			partInstanceId,
			pieceInstanceId,
			startedPlayback: now,
		})
		onPiecePlaybackStopped(context, recentResetModel, {
			partInstanceId,
			pieceInstanceId,
			stoppedPlayback: now,
		})
		expect(warnSpy).not.toHaveBeenCalled()

		const activeModel = makePlayoutModel({ resetTime: 0, partExists: true })
		onPiecePlaybackStarted(context, activeModel, {
			partInstanceId,
			pieceInstanceId,
			startedPlayback: now,
		})
		expect(warnSpy).toHaveBeenLastCalledWith(expect.stringContaining(`PieceInstance "${pieceInstanceId}"`))

		onPiecePlaybackStopped(context, activeModel, {
			partInstanceId,
			pieceInstanceId,
			stoppedPlayback: now,
		})
		expect(warnSpy).toHaveBeenLastCalledWith(expect.stringContaining(`PieceInstance "${pieceInstanceId}"`))
	})
})
