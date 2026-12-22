import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { Reaction, compareShallow } from 'mobx'
import type { SofieClient } from '#client-sdk/client/index.js'
import { Base } from '#client-sdk/structures/base.js'
import { useSofieClient } from '#client-sdk/react/sofieProvider.js'

/**
 * Watches a structure, and re-renders when a field the component read from it during render changes.
 * Getters count as fields, so reading `segment.parts` re-renders when parts are added, removed or reordered.
 * Imported from `@sofie-automation/client-sdk/react`.
 */
export function useSofie<T extends Base>(structure: T): T
/**
 * Selects a value from the client of the nearest SofieProvider, and re-renders only when that value changes.
 * Only the fields the selector reads are watched, so a change anywhere else doesn't run it again.
 * Arrays and plain objects are compared one level deep, so a selector can return a list of structures or the fields a component shows.
 * Imported from `@sofie-automation/client-sdk/react`.
 */
export function useSofie<T>(selector: (client: SofieClient) => T): T
export function useSofie<T>(source: Base | ((client: SofieClient) => T)): unknown {
	const client = useSofieClient()
	const [selection] = useState(() => new Selection())

	let structure: Base | undefined
	if (source instanceof Base) structure = selection.watch(source)
	else selection.select(() => source(client))

	const snapshot = useSyncExternalStore(selection.subscribe, selection.read, selection.read)
	useLayoutEffect(selection.settle)
	return structure ?? snapshot
}

/** One component's selection: the reads it watches and the last value it gave React. */
class Selection {
	/** The selector of the latest render, so a changed selector (e.g. a new id) is watched from then on. */
	private selector: (() => unknown) | undefined
	/** The watched structure, the proxy the component reads it through, and the last value seen of every field it read. */
	private watched: { structure: Base; proxy: Base; seen: Map<PropertyKey, unknown> } | undefined
	/** Bumped whenever a field the component read from the watched structure has changed. */
	private version = 0

	/** Watches the reads of the last run, while React is subscribed. */
	private reaction: Reaction | undefined
	private onChange: (() => void) | undefined
	private current: { value: unknown } | undefined

	public select(selector: () => unknown): void {
		this.selector = selector
		this.watched = undefined
	}

	/** Returns a proxy of the structure that records every field read through it. */
	public watch<T extends Base>(structure: T): T {
		if (this.watched?.structure !== structure) {
			const seen = new Map<PropertyKey, unknown>()
			const proxy = new Proxy(structure, {
				get(target, key) {
					const value = Reflect.get(target, key, target)
					seen.set(key, value)
					return value
				},
			})
			this.watched = { structure, proxy, seen }
		}
		return this.watched.proxy as T
	}

	/** Starts watching. Called by React once the component is mounted. */
	public subscribe = (onChange: () => void): (() => void) => {
		this.reaction = new Reaction('useSofie', onChange)
		this.onChange = onChange
		// Watch the reads right away, in case something changed between render and mount.
		this.read()
		return () => {
			this.reaction?.dispose()
			this.reaction = undefined
			this.onChange = undefined
		}
	}

	/**
	 * Watches what the render read from the watched structure.
	 * Called after every render: the component reads the structure only after the hook has run.
	 */
	public settle = (): void => {
		if (!this.watched || !this.reaction) return

		const rendered = this.current
		this.read()
		if (this.current !== rendered) this.onChange?.()
	}

	/**
	 * Runs the selection, watching its reads while subscribed.
	 * Returns the previous value while the next one equals it, so React sees the same reference and doesn't re-render.
	 */
	public read = (): unknown => {
		// track() runs its function synchronously, so the value is set before it is read.
		const run = {} as { value: unknown }
		const evaluate = () => (run.value = this.evaluate())
		if (this.reaction) this.reaction.track(evaluate)
		else evaluate()

		if (this.current && compareShallow(this.current.value, run.value)) return this.current.value
		this.current = { value: run.value }
		return run.value
	}

	/**
	 * The value React compares between renders.
	 * That is the selector's result, or for a watched structure the version.
	 */
	private evaluate(): unknown {
		if (!this.watched) return this.selector?.()

		// Every changed field is marked as seen, so the next read before the render doesn't bump the version again.
		const { structure, seen } = this.watched
		let changed = false
		for (const [key, value] of seen) {
			const now = Reflect.get(structure, key, structure)
			if (!compareShallow(value, now)) {
				seen.set(key, now)
				changed = true
			}
		}
		if (changed) this.version++
		return this.version
	}
}
