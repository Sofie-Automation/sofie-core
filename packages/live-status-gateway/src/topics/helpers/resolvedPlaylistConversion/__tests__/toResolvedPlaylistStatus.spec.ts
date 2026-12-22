import { describe, it, expect, vi } from 'vitest'
import { PlaylistTimingType } from '@sofie-automation/blueprints-integration'
import { PlaylistActivationStatus, ResolvedPlaylistTimingType } from '@sofie-automation/live-status-gateway-api'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import type { PartInstanceId, RundownId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { toResolvedPlaylistStatus } from '../events/toResolvedPlaylistStatus.js'
import {
	makePart,
	makePartInstance,
	makePieceInstance,
	makePlaylist,
	makeQuickLoop,
	makeRundown,
	makeSegment,
	makeTestShowStyleBaseExt,
} from './resolvedPlaylistConversionTestUtils.js'

vi.mock('../rundowns/toResolvedRundownStatus.js', () => ({
	toResolvedRundownStatus: vi.fn((_ctx, rundownId) => ({ id: rundownId })),
}))

describe('toResolvedPlaylistStatus', () => {
	it('returns empty payload when playlist or showStyle is missing', () => {
		const result = toResolvedPlaylistStatus({
			playlistState: undefined,
			rundownsState: [],
			showStyleBaseExtState: undefined,
			segmentsState: [],
			partsState: [],
			partInstancesInPlaylistState: [],
			piecesInPlaylistState: [],
			pieceInstancesInPlaylistState: [],
		})

		expect(result).toMatchObject({
			event: 'resolvedPlaylist',
			id: '',
			externalId: '',
			name: '',
			activationStatus: PlaylistActivationStatus.DEACTIVATED,
			rundowns: [],
			timing: {
				type: ResolvedPlaylistTimingType.FORWARD,
				startedPlayback: null,
				expectedDurationMs: null,
				expectedEnd: null,
			},
		})
	})

	it('assembles full payload and maps activation/timing/quickLoop', () => {
		const playlist = makePlaylist({
			activationId: protectString('activation0'),
			rehearsal: true,
			quickLoop: makeQuickLoop(),
			defaultBrandingId: null,
			currentPartInfo: { partInstanceId: protectString<PartInstanceId>('current_pi') },
			nextPartInfo: { partInstanceId: protectString<PartInstanceId>('next_pi') },
			startedPlayback: 1706371806000,
			timing: { type: PlaylistTimingType.BackTime, expectedDuration: 15000, expectedEnd: 1706371821000 },
		})

		const result = toResolvedPlaylistStatus({
			playlistState: playlist,
			rundownsState: [makeRundown('rundown0'), makeRundown('rundown1')],
			showStyleBaseExtState: makeTestShowStyleBaseExt(),
			segmentsState: [makeSegment('segment0', 'rundown0', 0)],
			partsState: [makePart('part0', 'rundown0', 'segment0', 0)],
			partInstancesInPlaylistState: [
				makePartInstance('current_pi', 'part0', 'segment0', 'rundown0'),
				makePartInstance('next_pi', 'part0', 'segment0', 'rundown0'),
			],
			piecesInPlaylistState: [makePieceInstance('piece0').piece],
			pieceInstancesInPlaylistState: [makePieceInstance('piece0')],
		})

		expect(result.activationStatus).toBe(PlaylistActivationStatus.REHEARSAL)
		expect(result.currentPartInstanceId).toBe('current_pi')
		expect(result.nextPartInstanceId).toBe('next_pi')
		expect(result.timing).toMatchObject({
			type: ResolvedPlaylistTimingType.BACK,
			startedPlayback: 1706371806000,
			expectedDurationMs: 15000,
			expectedEnd: 1706371821000,
		})
		expect(result.quickLoop).toBeDefined()
		expect(result.rundowns).toEqual([{ id: 'rundown0' }, { id: 'rundown1' }])
	})

	it('warns and omits quickLoop markers with unknown markerType', () => {
		const unknownMarkerType = 'unknownMarkerType'
		const mockLogger = { warn: vi.fn() } as any

		const playlist = makePlaylist({
			quickLoop: {
				locked: false,
				running: true,
				start: { type: unknownMarkerType },
				end: { type: 'rundown', id: protectString<RundownId>('rundown0') },
			} as any,
		})

		const result = toResolvedPlaylistStatus({
			playlistState: playlist,
			rundownsState: [makeRundown('rundown0'), makeRundown('rundown1')],
			showStyleBaseExtState: makeTestShowStyleBaseExt(),
			segmentsState: [],
			partsState: [],
			partInstancesInPlaylistState: [],
			piecesInPlaylistState: [],
			pieceInstancesInPlaylistState: [],
			logger: mockLogger,
		})

		expect(result.quickLoop?.start).toBeUndefined()
		expect(result.quickLoop?.end).toMatchObject({ markerType: 'rundown', rundownId: 'rundown0' })

		expect(mockLogger.warn).toHaveBeenCalledTimes(1)
		expect(mockLogger.warn).toHaveBeenCalledWith(
			'Unknown QuickLoop markerType encountered; omitting marker',
			expect.objectContaining({ markerType: unknownMarkerType })
		)
	})
})
