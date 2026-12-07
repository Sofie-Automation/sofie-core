import { describe, test, expect, beforeAll, beforeEach, vi } from 'vitest'
import { setupDefaultJobEnvironment } from '../../__mocks__/context.js'
import { setupMockPeripheralDevice, setupMockShowStyleCompound } from '../../__mocks__/presetCollections.js'
import {
	BlueprintResultSegment,
	ISegmentUserContext,
	IngestRundown,
	IngestSegment,
	NoteDisplayTarget,
	NoteSeverity,
} from '@sofie-automation/blueprints-integration'
import { getAutoNoteLocalId } from '@sofie-automation/corelib/dist/dataModel/Notes'
import { DBPart } from '@sofie-automation/corelib/dist/dataModel/Part'
import { DBSegment } from '@sofie-automation/corelib/dist/dataModel/Segment'
import { wrapDefaultObject } from '@sofie-automation/corelib/dist/settings/objectWithOverrides'
import {
	PeripheralDevice,
	PeripheralDeviceCategory,
	PeripheralDeviceType,
	PERIPHERAL_SUBTYPE_PROCESS,
} from '@sofie-automation/corelib/dist/dataModel/PeripheralDevice'
import { RundownSource } from '@sofie-automation/corelib/dist/dataModel/Rundown'
import { DBRundown } from '@sofie-automation/corelib/dist/dataModel/Rundown'
import { DBStudio } from '@sofie-automation/corelib/dist/dataModel/Studio'
import { wrapGenericIngestJob } from '../jobWrappers.js'
import { handleUpdatedRundown } from '../ingestRundownJobs.js'

const handleUpdatedRundownWrapped = wrapGenericIngestJob(handleUpdatedRundown)

function createRundownSource(peripheralDevice: PeripheralDevice): RundownSource {
	return {
		type: 'nrcs',
		peripheralDeviceId: peripheralDevice._id,
		nrcsName: peripheralDevice.nrcsName,
	}
}

describe('Blueprint segment notes', () => {
	let context = setupDefaultJobEnvironment()
	let device: PeripheralDevice

	beforeAll(async () => {
		context = setupDefaultJobEnvironment()

		const showStyleCompound = await setupMockShowStyleCompound(context)
		context.setStudio({
			...(context.rawStudio as DBStudio),
			settingsWithOverrides: wrapDefaultObject({
				...context.studio.settings,
			}),
			supportedShowStyleBase: [showStyleCompound._id],
		})

		device = await setupMockPeripheralDevice(
			context,
			PeripheralDeviceCategory.INGEST,
			PeripheralDeviceType.MOS,
			PERIPHERAL_SUBTYPE_PROCESS
		)

		vi.clearAllMocks()
	})

	beforeEach(async () => {
		await context.clearAllRundownsAndPlaylists()
	})

	async function ingestSegmentWithNotes(addNotes: (ctx: ISegmentUserContext) => void) {
		context.updateShowStyleBlueprint({
			getSegment: (ctx, ingestSegment: IngestSegment): BlueprintResultSegment => {
				addNotes(ctx)
				return {
					segment: { name: ingestSegment.name },
					parts: ingestSegment.parts.map((part) => ({
						part: { externalId: part.externalId, title: part.name },
						pieces: [],
						adLibPieces: [],
						actions: [],
					})),
				}
			},
		})

		const ingest: IngestRundown = {
			externalId: 'rundown_notes',
			name: 'Rundown',
			type: 'mock',
			payload: undefined,
			segments: [
				{
					externalId: 'segment0',
					name: 'Segment 0',
					rank: 0,
					payload: undefined,
					parts: [
						{ externalId: 'part0', name: 'Part 0', rank: 0, payload: undefined },
						{ externalId: 'part1', name: 'Part 1', rank: 1, payload: undefined },
					],
				},
			],
		}

		await handleUpdatedRundownWrapped(context, {
			rundownExternalId: ingest.externalId,
			ingestRundown: ingest,
			isCreateAction: true,
			rundownSource: createRundownSource(device),
		})

		const rundown = (await context.mockCollections.Rundowns.findOne({ externalId: ingest.externalId })) as DBRundown
		expect(rundown).toBeTruthy()

		const segments = (await context.mockCollections.Segments.findFetch({ rundownId: rundown._id })) as DBSegment[]
		expect(segments).toHaveLength(1)
		const parts = (await context.mockCollections.Parts.findFetch(
			{ rundownId: rundown._id },
			{ sort: { _rank: 1 } }
		)) as DBPart[]

		return { segment: segments[0], parts }
	}

	test('notes carry localId and display, and are split between segment and parts', async () => {
		const { segment, parts } = await ingestSegmentWithNotes((ctx) => {
			ctx.notifyUserNote({
				localId: 'header',
				severity: NoteSeverity.INFO,
				message: { key: 'Header note' },
				display: [NoteDisplayTarget.SegmentHeader],
			})
			ctx.notifyUserNote({
				localId: 'warn',
				severity: NoteSeverity.WARNING,
				message: { key: 'Part warning' },
				partExternalId: 'part1',
			})
			ctx.notifyUserError('Legacy error', undefined, 'part0')
		})

		expect(parts).toHaveLength(2)
		expect(segment.notes).toEqual([
			{
				type: NoteSeverity.INFO,
				message: { key: 'Header note', namespaces: [expect.any(String)] },
				localId: 'header',
				display: [NoteDisplayTarget.SegmentHeader],
				origin: { name: '' },
			},
		])
		expect(parts[0].notes).toEqual([
			{
				type: NoteSeverity.ERROR,
				message: { key: 'Legacy error', namespaces: [expect.any(String)] },
				localId: getAutoNoteLocalId({ key: 'Legacy error' }),
				origin: { name: '' },
			},
		])
		expect(parts[1].notes).toEqual([
			{
				type: NoteSeverity.WARNING,
				message: { key: 'Part warning', namespaces: [expect.any(String)] },
				localId: 'warn',
				origin: { name: '' },
			},
		])
	})

	test('a later note with the same localId, or the same message on the same part, replaces an earlier one', async () => {
		const { segment, parts } = await ingestSegmentWithNotes((ctx) => {
			ctx.notifyUserNote({ localId: 'shared', severity: NoteSeverity.INFO, message: { key: 'First' } })
			ctx.notifyUserNote({
				localId: null,
				severity: NoteSeverity.INFO,
				message: { key: 'Same' },
				partExternalId: 'part0',
			})
			ctx.notifyUserNote({
				localId: null,
				severity: NoteSeverity.INFO,
				message: { key: 'Same' },
				partExternalId: 'part1',
			})
			ctx.notifyUserNote({
				localId: 'shared',
				severity: NoteSeverity.WARNING,
				message: { key: 'Second' },
				partExternalId: 'part1',
			})
			ctx.notifyUserNote({
				localId: null,
				severity: NoteSeverity.ERROR,
				message: { key: 'Same' },
				partExternalId: 'part0',
			})
		})

		expect(segment.notes).toEqual([])
		expect(parts[0].notes).toEqual([
			expect.objectContaining({ type: NoteSeverity.ERROR, localId: getAutoNoteLocalId({ key: 'Same' }) }),
		])
		expect(parts[1].notes).toEqual([
			expect.objectContaining({ type: NoteSeverity.INFO, localId: getAutoNoteLocalId({ key: 'Same' }) }),
			expect.objectContaining({ type: NoteSeverity.WARNING, localId: 'shared' }),
		])
	})

	test('a reserved localId fails the segment', async () => {
		const { segment } = await ingestSegmentWithNotes((ctx) => {
			ctx.notifyUserNote({ localId: 'auto:abc', severity: NoteSeverity.INFO, message: { key: 'Bad' } })
		})

		// The blueprint threw, so an error segment is produced
		expect(segment.notes).toEqual([
			expect.objectContaining({
				type: NoteSeverity.ERROR,
				message: expect.objectContaining({ key: expect.stringContaining('Internal Error') }),
			}),
		])
	})
})
