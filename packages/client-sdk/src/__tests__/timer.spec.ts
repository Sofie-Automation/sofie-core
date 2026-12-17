import { describe, it, expect, vi, afterEach } from 'vitest'
import { Timer } from '#client-sdk/structures/timing/timer.js'

describe('Timer', () => {
	describe('running', () => {
		const timer = new Timer({ paused: false, zeroTime: 10000 })

		it('counts down to its zero time', () => {
			expect(timer.valueAt(4000)).toBe(6000)
			expect(timer.valueAt(12000)).toBe(-2000)
			expect(timer.zeroTimeAt(4000)).toBe(10000)
			expect(timer.isRunningAt(4000)).toBe(true)
		})
	})

	describe('running until its pause time', () => {
		const timer = new Timer({ paused: false, zeroTime: 10000, pauseTime: 8000 })

		it('counts until the pause time', () => {
			expect(timer.valueAt(4000)).toBe(6000)
			expect(timer.isRunningAt(4000)).toBe(true)
		})

		it('holds from the pause time', () => {
			expect(timer.valueAt(9000)).toBe(2000)
			expect(timer.zeroTimeAt(9000)).toBe(11000)
			expect(timer.isRunningAt(9000)).toBe(false)
		})
	})

	describe('paused', () => {
		const timer = new Timer({ paused: true, duration: 5000 })

		it('holds at its duration', () => {
			expect(timer.valueAt(4000)).toBe(5000)
			expect(timer.zeroTimeAt(4000)).toBe(9000)
			expect(timer.isRunningAt(4000)).toBe(false)
		})
	})

	describe('paused until it resumes', () => {
		const timer = new Timer({ paused: true, duration: 5000, resumesAt: 6000 })

		it('holds until it resumes', () => {
			expect(timer.valueAt(4000)).toBe(5000)
			expect(timer.isRunningAt(4000)).toBe(false)
		})

		it('counts down from its duration once it resumes', () => {
			expect(timer.valueAt(8000)).toBe(3000)
			expect(timer.zeroTimeAt(8000)).toBe(11000)
			expect(timer.isRunningAt(8000)).toBe(true)
		})
	})

	describe('read now', () => {
		afterEach(() => vi.useRealTimers())

		it('reads its value, zero time and whether it runs at the current time', () => {
			vi.useFakeTimers({ now: 4000 })
			const timer = new Timer({ paused: false, zeroTime: 10000, pauseTime: 8000 })

			expect(timer.value).toBe(6000)
			expect(timer.zeroTime).toBe(10000)
			expect(timer.isRunning).toBe(true)

			vi.setSystemTime(9000)
			expect(timer.value).toBe(2000)
			expect(timer.zeroTime).toBe(11000)
			expect(timer.isRunning).toBe(false)
		})

		it('has the fields Sofie sent', () => {
			const timer = new Timer({ paused: true, duration: 5000, resumesAt: 6000 })

			expect(timer).toMatchObject({ paused: true, pauseTime: null, resumesAt: 6000 })
		})
	})
})
