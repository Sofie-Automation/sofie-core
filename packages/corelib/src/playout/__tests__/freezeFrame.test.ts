import { describe, it, expect } from 'vitest'
import { SourceLayerType, type ISourceLayer } from '@sofie-automation/blueprints-integration'
import type { PieceInstance } from '../../dataModel/PieceInstance.js'
import type { SourceLayers } from '../../dataModel/ShowStyleBase.js'
import { calculateFreezeFrameTime, type FreezeFramePart } from '../freezeFrame.js'

const START = 100000

function layer(id: string, type: SourceLayerType, onPresenterScreen = true, rank = 0): ISourceLayer {
	return { _id: id, _rank: rank, name: id, type, onPresenterScreen }
}

const SOURCE_LAYERS: SourceLayers = {
	vt: layer('vt', SourceLayerType.VT),
	hidden: layer('hidden', SourceLayerType.VT, false),
	lights: layer('lights', SourceLayerType.LIGHTS),
}

function clip(sourceLayerId: string, content: Record<string, number | boolean>, start = 0): PieceInstance {
	return {
		_id: `piece_${sourceLayerId}`,
		piece: { sourceLayerId, enable: { start }, content },
	} as unknown as PieceInstance
}

function part(values: Partial<FreezeFramePart>): FreezeFramePart {
	return { plannedStartedPlayback: START, autoNext: false, expectedDuration: 10000, ...values }
}

describe('calculateFreezeFrameTime', () => {
	it('is when a clip shorter than its part ends, after its seek and with its postroll', () => {
		const pieceInstances = [clip('vt', { sourceDuration: 8000, seek: 1000, postrollDuration: 200 }, 500)]

		expect(calculateFreezeFrameTime(part({}), pieceInstances, SOURCE_LAYERS)).toBe(START + 500 + 7000 + 200)
	})

	it('is none for a clip longer than its part, as the part ends first', () => {
		expect(
			calculateFreezeFrameTime(part({}), [clip('vt', { sourceDuration: 12000 })], SOURCE_LAYERS)
		).toBeUndefined()
	})

	it('is none for a clip that ends less than 0.5 s before its part, for a part that is taken by hand', () => {
		expect(
			calculateFreezeFrameTime(part({}), [clip('vt', { sourceDuration: 9600 })], SOURCE_LAYERS)
		).toBeUndefined()
		expect(calculateFreezeFrameTime(part({}), [clip('vt', { sourceDuration: 9400 })], SOURCE_LAYERS)).toBe(
			START + 9400
		)
	})

	it('is when the clip ends, in a part with no planned length', () => {
		const untimed = part({ expectedDuration: undefined })

		expect(calculateFreezeFrameTime(untimed, [clip('vt', { sourceDuration: 12000 })], SOURCE_LAYERS)).toBe(
			START + 12000
		)
	})

	it('is none for a clip that loops', () => {
		expect(
			calculateFreezeFrameTime(part({}), [clip('vt', { sourceDuration: 8000, loop: true })], SOURCE_LAYERS)
		).toBeUndefined()
	})

	it('is none for a clip longer than its part, for a part that auto-nexts', () => {
		const autoNext = part({ autoNext: true })

		expect(
			calculateFreezeFrameTime(autoNext, [clip('vt', { sourceDuration: 12000 })], SOURCE_LAYERS)
		).toBeUndefined()
		expect(calculateFreezeFrameTime(autoNext, [clip('vt', { sourceDuration: 9800 })], SOURCE_LAYERS)).toBe(
			START + 9800
		)
	})

	it('is none until the part has a start', () => {
		const notStarted = part({ plannedStartedPlayback: undefined })

		expect(
			calculateFreezeFrameTime(notStarted, [clip('vt', { sourceDuration: 8000 })], SOURCE_LAYERS)
		).toBeUndefined()
	})

	it('is none for a clip that the presenter screens do not show, or that has no length', () => {
		for (const pieceInstance of [
			clip('hidden', { sourceDuration: 8000 }),
			clip('lights', { sourceDuration: 8000 }),
			clip('vt', {}),
		]) {
			expect(calculateFreezeFrameTime(part({}), [pieceInstance], SOURCE_LAYERS)).toBeUndefined()
		}
	})
})
