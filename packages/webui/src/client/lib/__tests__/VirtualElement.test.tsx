import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import { VirtualElement } from '../VirtualElement.js'

let latestOnInViewChange: ((inView: boolean) => void) | undefined

vi.mock('../viewPort.js', () => ({
	getViewPortScrollingState: () => ({
		isProgrammaticScrollInProgress: false,
		lastProgrammaticScrollTime: 0,
	}),
}))

vi.mock('react-intersection-observer', () => ({
	InView: ({
		children,
		className,
		onChange,
	}: {
		children: React.ReactNode
		className?: string
		onChange?: (inView: boolean) => void
	}) => {
		latestOnInViewChange = onChange
		return <div className={className}>{children}</div>
	},
}))

class MockResizeObserver {
	static latestInstance: MockResizeObserver | undefined
	readonly observed = new Set<Element>()
	private readonly callback: ResizeObserverCallback

	constructor(callback: ResizeObserverCallback) {
		this.callback = callback
		MockResizeObserver.latestInstance = this
	}

	observe(target: Element): void {
		this.observed.add(target)
	}

	unobserve(target: Element): void {
		this.observed.delete(target)
	}

	disconnect(): void {
		this.observed.clear()
	}

	triggerResize(target: Element): void {
		if (!this.observed.has(target)) return
		this.callback([{ target } as ResizeObserverEntry], this as unknown as ResizeObserver)
	}
}

function mockElementHeight(element: Element, getHeight: () => number): void {
	Object.defineProperty(element, 'getBoundingClientRect', {
		configurable: true,
		value: () => ({
			x: 0,
			y: 0,
			top: 0,
			left: 0,
			right: 1000,
			bottom: getHeight(),
			width: 1000,
			height: getHeight(),
			toJSON: () => ({}),
		}),
	})
}

describe('VirtualElement', () => {
	const originalResizeObserver = global.ResizeObserver
	const originalRequestAnimationFrame = window.requestAnimationFrame
	const originalRequestIdleCallback = window.requestIdleCallback
	const originalCancelIdleCallback = window.cancelIdleCallback

	beforeEach(() => {
		vi.useFakeTimers()
		latestOnInViewChange = undefined
		global.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver
		window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
			cb(0)
			return 0
		}) as typeof window.requestAnimationFrame
		window.requestIdleCallback = ((cb: IdleRequestCallback) => {
			cb({ didTimeout: false, timeRemaining: () => 50 })
			return 1
		}) as typeof window.requestIdleCallback
		window.cancelIdleCallback = vi.fn()
	})

	afterEach(() => {
		vi.useRealTimers()
		global.ResizeObserver = originalResizeObserver
		window.requestAnimationFrame = originalRequestAnimationFrame
		window.requestIdleCallback = originalRequestIdleCallback
		window.cancelIdleCallback = originalCancelIdleCallback
	})

	test('leaves height unconstrained while visible and preserves updated height when virtualized', () => {
		let wrapperHeight = 244

		const { container, unmount } = render(
			<VirtualElement
				className="segment-timeline-wrapper--shelf"
				id="segment-1"
				initialShow={true}
				placeholderHeight={460}
			>
				<div className="segment-timeline" />
				<div className="rundown-view-shelf dashboard-panel" />
			</VirtualElement>
		)

		const wrapper = container.querySelector('#segment-1') as HTMLDivElement
		mockElementHeight(wrapper, () => wrapperHeight)

		const observer = MockResizeObserver.latestInstance!
		expect(observer.observed.has(wrapper)).toBe(true)

		// Initial resize measurement while visible: wrapper keeps height: auto (no inline height)
		act(() => {
			observer.triggerResize(wrapper)
		})
		expect(wrapper.style.height).toBe('')

		// Shelf expands (Compact -> Large): wrapper height grows naturally and ResizeObserver records it
		wrapperHeight = 275
		act(() => {
			observer.triggerResize(wrapper)
		})
		expect(wrapper.style.height).toBe('')

		// Scroll out of view: wrapper switches to placeholder with the latest measured height
		act(() => {
			latestOnInViewChange?.(false)
			vi.advanceTimersByTime(150)
		})
		expect(wrapper.querySelector('.virtual-element-placeholder')).toBeInTheDocument()
		expect(wrapper.style.height).toBe('275px')

		unmount()
	})
})
