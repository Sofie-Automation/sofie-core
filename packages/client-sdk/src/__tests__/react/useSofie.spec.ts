/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createElement, type ReactNode } from 'react'
import { act, render, screen } from '@testing-library/react'
import type { SofieClient } from '#client-sdk/client/index.js'
import { SofieProvider, useSofieClient } from '#client-sdk/react/sofieProvider.js'
import { useSofie } from '#client-sdk/react/useSofie.js'
import type { Segment } from '#client-sdk/structures/segment.js'
import { Fixture } from '../harness/fixtures.js'

vi.mock('#client-sdk/connection/lsgConnection.js', async () => vi.importActual('../harness/fakeConnection'))

describe('useSofie', () => {
	let client: SofieClient
	/** What every render of the component under test showed, in order. */
	let renders: string[]

	beforeEach(() => {
		client = Fixture.client().client
		Fixture.fill(client)
		renders = []
	})

	/** Renders a component inside a provider for the client. */
	const mount = (component: () => ReactNode) =>
		render(createElement(SofieProvider, { client }, createElement(component)))

	const renamePart = (name: string) =>
		act(() => client.parts.apply({ type: 'upsert', entity: Fixture.part({ name }) }))

	describe('with a selector', () => {
		function PartName(): ReactNode {
			const name = useSofie((c) => c.parts.get('part0')?.name)
			renders.push(String(name))
			return name
		}

		it('renders the selected value, and again when it changes', () => {
			mount(PartName)
			renamePart('Renamed')

			expect(screen.getByText('Renamed')).toBeTruthy()
			expect(renders).toEqual(['Part', 'Renamed'])
		})

		it("doesn't re-render for a field it didn't read", () => {
			mount(PartName)

			act(() => client.parts.apply({ type: 'upsert', entity: Fixture.part({ autoNext: true }) }))

			expect(renders).toEqual(['Part'])
		})

		it("doesn't re-render while a list holds the same structures", () => {
			function PartCount(): ReactNode {
				const parts = useSofie((c) => c.segments.get('segment0')?.parts ?? [])
				renders.push(String(parts.length))
				return parts.length
			}
			mount(PartCount)

			renamePart('Renamed')
			act(() => client.parts.apply({ type: 'upsert', entity: Fixture.part({ id: 'part1', rank: 1 }) }))

			expect(renders).toEqual(['1', '2'])
		})

		it('watches a changed selector from then on', () => {
			function NameOf({ id }: { id: string }): ReactNode {
				const name = useSofie((c) => c.parts.get(id)?.name)
				renders.push(String(name))
				return name
			}
			act(() =>
				client.parts.apply({ type: 'upsert', entity: Fixture.part({ id: 'part1', name: 'Other', rank: 1 }) })
			)
			const view = render(createElement(SofieProvider, { client }, createElement(NameOf, { id: 'part0' })))

			view.rerender(createElement(SofieProvider, { client }, createElement(NameOf, { id: 'part1' })))
			act(() =>
				client.parts.apply({ type: 'upsert', entity: Fixture.part({ id: 'part1', name: 'Changed', rank: 1 }) })
			)

			expect(renders.at(-1)).toBe('Changed')
			expect(screen.getByText('Changed')).toBeTruthy()
		})
	})

	describe('with a structure', () => {
		let segment: Segment

		beforeEach(() => {
			segment = Fixture.require(client.segments.get('segment0'))
		})

		function SegmentView(): ReactNode {
			const seg = useSofie(segment)
			const text = `${seg.name}: ${seg.parts.length}`
			renders.push(text)
			return text
		}

		it('re-renders when a field it read changes', () => {
			mount(SegmentView)

			act(() => client.segments.apply({ type: 'upsert', entity: Fixture.segment({ name: 'Renamed' }) }))

			expect(screen.getByText('Renamed: 1')).toBeTruthy()
		})

		it('re-renders when a getter it read changes', () => {
			mount(SegmentView)

			act(() => client.parts.apply({ type: 'upsert', entity: Fixture.part({ id: 'part1', rank: 1 }) }))

			expect(renders).toEqual(['Segment: 1', 'Segment: 2'])
		})

		it("doesn't re-render for a field it didn't read", () => {
			mount(SegmentView)

			act(() => client.segments.apply({ type: 'upsert', entity: Fixture.segment({ isHidden: true }) }))

			expect(renders).toEqual(['Segment: 1'])
		})
	})

	it('tracks what it reads while mounted, and stops after unmounting', async () => {
		const fixture = Fixture.client({ track: [] })
		client = fixture.client
		function Notifications(): ReactNode {
			return useSofie((c) => c.notifications.all().length)
		}

		const view = mount(Notifications)
		await act(async () => Fixture.settle())
		expect([...fixture.connection.listened]).toEqual(['notifications'])

		view.unmount()
		await act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
		expect(fixture.connection.listened.size).toBe(0)
	})
})

describe('SofieProvider', () => {
	it('gives the hooks its client', () => {
		const { client } = Fixture.client()
		let found: SofieClient | undefined
		function Reader(): ReactNode {
			found = useSofieClient()
			return null
		}

		render(createElement(SofieProvider, { client }, createElement(Reader)))

		expect(found).toBe(client)
	})

	it('is required by the hooks', () => {
		function Orphan(): ReactNode {
			return useSofie((c) => c.playlists.all().length)
		}
		// React logs the error too.
		const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)

		expect(() => render(createElement(Orphan))).toThrow('need a SofieProvider')
		consoleError.mockRestore()
	})
})
