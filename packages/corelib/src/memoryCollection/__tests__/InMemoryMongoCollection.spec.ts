import { protectString, type ProtectedString } from '../../protectedString.js'
import type { MongoFieldSpecifier, ObserveCallbacks, ObserveChangesCallbacks } from '../../mongo.js'
import { InMemoryMongoCollection } from '../InMemoryMongoCollection.js'
import { testWithAbort } from '../../__mocks__/testWithAbort.js'
import { createChildAbort } from '../../abortScope.js'

interface Thing {
	_id: ProtectedString<'ThingId'>
	name: string
	rank: number
	group?: string
	tags?: string[]
}

const id = (s: string) => protectString<Thing['_id']>(s)
const thing = (s: string, props: Partial<Thing> = {}): Thing => ({
	_id: id(s),
	name: props.name ?? s,
	rank: props.rank ?? 0,
	...props,
})

function makeCollection(): InMemoryMongoCollection<Thing> {
	return new InMemoryMongoCollection<Thing>('things')
}

describe('CRUD basics', () => {
	test('insert generates an id when absent', () => {
		const c = new InMemoryMongoCollection<Thing>('things', { idGenerator: () => protectString('GEN') })
		const insertedId = c.insert({ name: 'a', rank: 1 } as Thing)
		expect(insertedId).toBe('GEN')
		expect(c.findOne('GEN' as any)?.name).toBe('a')
	})

	test('insert throws on duplicate key', () => {
		const c = makeCollection()
		c.insert(thing('a'))
		expect(() => c.insert(thing('a'))).toThrow(/Duplicate key/)
	})

	test('find by {} returns all', () => {
		const c = makeCollection()
		c.insert(thing('a'))
		c.insert(thing('b'))
		expect(c.findFetch().map((d) => d._id)).toEqual([id('a'), id('b')])
	})

	test('find by _id string', () => {
		const c = makeCollection()
		c.insert(thing('a'))
		c.insert(thing('b'))
		expect(c.findFetch('b' as any).map((d) => d._id)).toEqual([id('b')])
	})

	test('find by _id object', () => {
		const c = makeCollection()
		c.insert(thing('a'))
		c.insert(thing('b'))
		expect(c.findFetch({ _id: id('a') }).map((d) => d._id)).toEqual([id('a')])
	})

	test('find by field', () => {
		const c = makeCollection()
		c.insert(thing('a', { group: 'g1' }))
		c.insert(thing('b', { group: 'g2' }))
		c.insert(thing('c', { group: 'g1' }))
		expect(c.findFetch({ group: 'g1' }).map((d) => d._id)).toEqual([id('a'), id('c')])
	})

	test('sort / skip / limit', () => {
		const c = makeCollection()
		c.insert(thing('a', { rank: 3 }))
		c.insert(thing('b', { rank: 1 }))
		c.insert(thing('c', { rank: 2 }))
		expect(c.findFetch({}, { sort: { rank: 1 } }).map((d) => d._id)).toEqual([id('b'), id('c'), id('a')])
		expect(c.findFetch({}, { sort: { rank: 1 }, limit: 2 }).map((d) => d._id)).toEqual([id('b'), id('c')])
		expect(c.findFetch({}, { sort: { rank: 1 }, skip: 1 }).map((d) => d._id)).toEqual([id('c'), id('a')])
	})

	test('projection', () => {
		const c = makeCollection()
		c.insert(thing('a', { name: 'x', rank: 7 }))
		const [doc] = c.findFetch({}, { projection: { name: 1 } as MongoFieldSpecifier<Thing> })
		expect(doc).toEqual({ _id: id('a'), name: 'x' })
	})

	test('fields + projection together throws', () => {
		const c = makeCollection()
		c.insert(thing('a'))
		expect(() => c.findFetch({}, { fields: { name: 1 }, projection: { name: 1 } } as any)).toThrow(/Only one of/)
	})

	test('findOne returns a single doc or undefined', () => {
		const c = makeCollection()
		c.insert(thing('a'))
		expect(c.findOne('a' as any)?._id).toEqual(id('a'))
		expect(c.findOne('missing' as any)).toBeUndefined()
	})

	test('count', () => {
		const c = makeCollection()
		c.insert(thing('a', { group: 'g' }))
		c.insert(thing('b', { group: 'g' }))
		c.insert(thing('c'))
		expect(c.count()).toBe(3)
		expect(c.count({ group: 'g' })).toBe(2)
	})
})

describe('selectors built by action trigger filter chains', () => {
	// Server-side action triggers evaluate the meteor-lib filter chains against in-memory caches, while the
	// webui evaluates the very same selectors with minimongo. Both must give the same answer.
	interface AdLib {
		_id: ProtectedString<'AdLibId'>
		display: { tags?: string[] }
	}
	const adLib = (s: string, tags: string[] | undefined): AdLib => ({
		_id: protectString(s),
		display: tags ? { tags } : {},
	})

	test('a "tag" filter (`display.tags: { $all }`) matches adlibs carrying every listed tag', () => {
		// The shape produced by meteor-lib `compileAdLibPieceFilter` / `compileAdLibActionFilter` for a 'tag' link
		const c = new InMemoryMongoCollection<AdLib>('adLibs')
		c.insert(adLib('both', ['camera', 'wide']))
		c.insert(adLib('one', ['camera']))
		c.insert(adLib('other', ['vt']))
		c.insert(adLib('none', undefined))

		expect(c.findFetch({ 'display.tags': { $all: ['camera', 'wide'] } } as any).map((d) => d._id)).toEqual(['both'])
		expect(c.findFetch({ 'display.tags': { $all: ['camera'] } } as any).map((d) => d._id)).toEqual(['both', 'one'])
	})
})

describe('update', () => {
	test('single vs multi', () => {
		const c = makeCollection()
		c.insert(thing('a', { group: 'g' }))
		c.insert(thing('b', { group: 'g' }))

		expect(c.update({ group: 'g' }, { $set: { rank: 1 } })).toBe(1)
		expect(c.findFetch({ rank: 1 })).toHaveLength(1)

		expect(c.update({ group: 'g' }, { $set: { rank: 5 } }, { multi: true })).toBe(2)
		expect(c.findFetch({ rank: 5 })).toHaveLength(2)
	})

	test('modifiers: $set/$unset/$push/$pull/$addToSet/$rename', () => {
		const c = makeCollection()
		c.insert(thing('a', { rank: 1, group: 'g', tags: ['x'] }))

		c.update('a' as any, { $set: { rank: 2 } })
		expect(c.findOne('a' as any)?.rank).toBe(2)

		c.update('a' as any, { $unset: { group: 1 } as any })
		expect(c.findOne('a' as any)?.group).toBeUndefined()

		c.update('a' as any, { $push: { tags: 'y' } as any })
		expect(c.findOne('a' as any)?.tags).toEqual(['x', 'y'])

		c.update('a' as any, { $pull: { tags: 'x' } as any })
		expect(c.findOne('a' as any)?.tags).toEqual(['y'])

		c.update('a' as any, { $addToSet: { tags: 'y' } as any })
		expect(c.findOne('a' as any)?.tags).toEqual(['y'])

		c.update('a' as any, { $rename: { name: 'label' } })
		expect((c.findOne('a' as any) as any)?.label).toBe('a')
	})

	test('_id is immutable: a $set on _id must not re-key or overwrite another doc', () => {
		const c = makeCollection()
		c.insert(thing('a', { rank: 1 }))
		c.insert(thing('b', { rank: 2 }))

		// Attempt to change a's _id to collide with b. _id must stay 'a' and b must be untouched.
		c.update('a' as any, { $set: { _id: id('b') } as any })

		expect(c.findOne('a' as any)).toMatchObject({ _id: id('a'), rank: 1 })
		expect(c.findOne('b' as any)).toMatchObject({ _id: id('b'), rank: 2 })
		expect(c.findFetch({})).toHaveLength(2)
	})
})

describe('replace', () => {
	test('replaces an existing doc', () => {
		const c = makeCollection()
		c.insert(thing('a', { name: 'x', rank: 1, group: 'g' }))
		const replaced = c.replace({ _id: id('a'), name: 'y', rank: 2 } as Thing)
		expect(replaced).toBe(true)
		const doc = c.findOne('a' as any)
		expect(doc).toEqual({ _id: id('a'), name: 'y', rank: 2 })
	})

	test('missing  → inserts', () => {
		const c = makeCollection()
		expect(c.replace({ _id: id('a'), name: 'y', rank: 2 } as Thing)).toBe(false)
		expect(c.findOne('a' as any)?.name).toBe('y')
	})
})

describe('remove', () => {
	test('single / multi / none', () => {
		const c = makeCollection()
		c.insert(thing('a', { group: 'g' }))
		c.insert(thing('b', { group: 'g' }))
		c.insert(thing('c'))

		expect(c.remove('c' as any)).toBe(1)
		expect(c.remove({ group: 'g' })).toBe(2)
		expect(c.remove('missing' as any)).toBe(0)
		expect(c.findFetch()).toHaveLength(0)
	})
})

describe('bulkWrite', () => {
	test('all arms', () => {
		const c = makeCollection()
		c.insert(thing('keep', { rank: 0 }))
		c.insert(thing('del1'))
		c.insert(thing('del2', { group: 'g' }))
		c.insert(thing('upd', { rank: 1 }))
		c.insert(thing('repl', { name: 'old', rank: 1 }))

		c.bulkWrite([
			{ insertOne: { document: thing('ins') } as any },
			{ updateOne: { filter: { _id: id('upd') }, update: { $set: { rank: 10 } } } as any },
			{ updateMany: { filter: { rank: 0 }, update: { $set: { name: 'zero' } } } as any },
			{ deleteOne: { filter: { _id: id('del1') } } as any },
			{ deleteMany: { filter: { group: 'g' } } as any },
			{
				replaceOne: {
					filter: { _id: id('repl') },
					replacement: { _id: id('repl'), name: 'new', rank: 2 },
				} as any,
			},
		])

		expect(c.findOne('ins' as any)).toBeTruthy()
		expect(c.findOne('upd' as any)?.rank).toBe(10)
		expect(c.findOne('keep' as any)?.name).toBe('zero')
		expect(c.findOne('del1' as any)).toBeUndefined()
		expect(c.findOne('del2' as any)).toBeUndefined()
		expect(c.findOne('repl' as any)).toEqual({ _id: id('repl'), name: 'new', rank: 2 })
	})
})

describe('isolation / cloning', () => {
	test('mutating a returned doc does not affect the store', () => {
		const c = makeCollection()
		c.insert(thing('a', { tags: ['x'] }))
		const doc = c.findOne('a' as any)
		if (!doc) throw new Error('expected doc')
		doc.name = 'mutated'
		;(doc.tags as string[]).push('y')
		expect(c.findOne('a' as any)?.name).toBe('a')
		expect(c.findOne('a' as any)?.tags).toEqual(['x'])
	})

	test('mutating the inserted source object does not affect the store', () => {
		const c = makeCollection()
		const source = thing('a', { tags: ['x'] })
		c.insert(source)
		source.name = 'mutated'
		;(source.tags as string[]).push('y')
		expect(c.findOne('a' as any)?.name).toBe('a')
		expect(c.findOne('a' as any)?.tags).toEqual(['x'])
	})
})

describe('mockSetData / clear', () => {
	testWithAbort('mockSetData (array) bulk-replaces and fires no events', ({ signal }) => {
		const c = makeCollection()
		const added = jest.fn()
		c.observe({ added }, undefined, { signal: signal })
		added.mockClear()

		c.mockSetData([thing('a'), thing('b')])
		expect(c.findFetch()).toHaveLength(2)
		expect(added).not.toHaveBeenCalled()
	})

	test('mockSetData (record) and clear', () => {
		const c = makeCollection()
		c.mockSetData({ a: thing('a'), b: thing('b') })
		expect(c.findFetch()).toHaveLength(2)
		c.clear()
		expect(c.findFetch()).toHaveLength(0)
	})
})

describe('onChange', () => {
	testWithAbort('fires on writes, not on mockSetData/clear; aborting unsubscribes', ({ signal }) => {
		const c = makeCollection()
		const cb = jest.fn()
		const localAbort = createChildAbort(signal)
		c.onChange(cb, localAbort.signal)

		c.insert(thing('a'))
		expect(cb).toHaveBeenCalledTimes(1)

		c.update('a' as any, { $set: { rank: 2 } })
		c.remove('a' as any)
		expect(cb).toHaveBeenCalledTimes(3)

		cb.mockClear()
		c.mockSetData([thing('b')])
		c.clear()
		expect(cb).not.toHaveBeenCalled()

		localAbort.abort()
		c.insert(thing('d'))
		expect(cb).not.toHaveBeenCalled()
	})

	test('can be registered via constructor options', () => {
		const cb = jest.fn()
		const c = new InMemoryMongoCollection<Thing>('things', { onChange: cb })
		c.insert(thing('a'))
		expect(cb).toHaveBeenCalledTimes(1)
	})
})

describe('observe (full document)', () => {
	function spyCallbacks(): ObserveCallbacks<Thing> & {
		added: jest.Mock
		changed: jest.Mock
		removed: jest.Mock
	} {
		return { added: jest.fn(), changed: jest.fn(), removed: jest.fn() } as any
	}

	testWithAbort('initial snapshot delivered as added', ({ signal }) => {
		const c = makeCollection()
		c.insert(thing('a'))
		c.insert(thing('b'))
		const cb = spyCallbacks()
		c.observe(cb, undefined, { signal: signal })
		expect(cb.added).toHaveBeenCalledTimes(2)
	})

	testWithAbort('synchronous added on insert', ({ signal }) => {
		const c = makeCollection()
		const cb = spyCallbacks()
		c.observe(cb, undefined, { signal: signal })
		c.insert(thing('a', { name: 'x' }))
		expect(cb.added).toHaveBeenCalledTimes(1)
		expect(cb.added.mock.calls[0][0]).toMatchObject({ _id: id('a'), name: 'x' })
	})

	testWithAbort('changed carries a correct oldDoc and a real new doc', ({ signal }) => {
		const c = makeCollection()
		c.insert(thing('a', { rank: 1 }))
		const cb = spyCallbacks()
		c.observe(cb, undefined, { signal: signal })
		c.update('a' as any, { $set: { rank: 2 } })
		expect(cb.changed).toHaveBeenCalledTimes(1)
		const [newDoc, oldDoc] = cb.changed.mock.calls[0]
		expect(newDoc.rank).toBe(2)
		expect(oldDoc.rank).toBe(1)
	})

	testWithAbort('no changed callback when the update is a no-op', ({ signal }) => {
		const c = makeCollection()
		c.insert(thing('a', { rank: 1 }))
		const cb = spyCallbacks()
		c.observe(cb, undefined, { signal: signal })
		c.update('a' as any, { $set: { rank: 1 } })
		expect(cb.changed).not.toHaveBeenCalled()
	})

	testWithAbort('removed on delete', ({ signal }) => {
		const c = makeCollection()
		c.insert(thing('a'))
		const cb = spyCallbacks()
		c.observe(cb, undefined, { signal: signal })
		c.remove('a' as any)
		expect(cb.removed).toHaveBeenCalledTimes(1)
		expect(cb.removed.mock.calls[0][0]).toMatchObject({ _id: id('a') })
	})

	testWithAbort('selector-window transitions: added/removed as a doc enters/leaves', ({ signal }) => {
		const c = makeCollection()
		const cb = spyCallbacks()
		c.observe(cb, { group: 'g' }, { signal: signal })

		c.insert(thing('a', { group: 'other' }))
		expect(cb.added).not.toHaveBeenCalled()

		c.update('a' as any, { $set: { group: 'g' } })
		expect(cb.added).toHaveBeenCalledTimes(1)

		c.update('a' as any, { $set: { group: 'other' } })
		expect(cb.removed).toHaveBeenCalledTimes(1)
	})

	testWithAbort('delivered docs are isolated clones', ({ signal }) => {
		const c = makeCollection()
		const cb = spyCallbacks()
		c.observe(cb, undefined, { signal: signal })
		c.insert(thing('a', { tags: ['x'] }))
		const delivered = cb.added.mock.calls[0][0]
		delivered.tags.push('y')
		expect(c.findOne('a' as any)?.tags).toEqual(['x'])
	})

	testWithAbort('aborting unregisters the observer and stops callbacks', ({ signal }) => {
		const c = makeCollection()
		const cb = spyCallbacks()
		const localAbort = createChildAbort(signal)
		c.observe(cb, undefined, { signal: localAbort.signal })
		expect(c.observers).toHaveLength(1)
		localAbort.abort()
		expect(c.observers).toHaveLength(0)
		c.insert(thing('a'))
		expect(cb.added).not.toHaveBeenCalled()
	})

	testWithAbort('observer entry exposes the raw callbacks + query', ({ signal }) => {
		const c = makeCollection()
		const cb = spyCallbacks()
		c.observe(cb, { group: 'g' }, { signal: signal })
		expect(c.observers[0].query).toEqual({ group: 'g' })
		expect(c.observers[0].callbacksObserve).toBe(cb)
		expect(c.observers[0].callbacksChanges).toBeUndefined()
	})
})

describe('observeChanges', () => {
	function spyCallbacks(): ObserveChangesCallbacks<Thing> & {
		added: jest.Mock
		changed: jest.Mock
		removed: jest.Mock
	} {
		return { added: jest.fn(), changed: jest.fn(), removed: jest.fn() } as any
	}

	testWithAbort('added delivers id + fields (minus _id)', ({ signal }) => {
		const c = makeCollection()
		const cb = spyCallbacks()
		c.observeChanges(cb, undefined, { signal: signal })
		c.insert(thing('a', { name: 'x', rank: 3 }))
		expect(cb.added).toHaveBeenCalledTimes(1)
		const [deliveredId, fields] = cb.added.mock.calls[0]
		expect(deliveredId).toEqual(id('a'))
		expect(fields).toEqual({ name: 'x', rank: 3 })
	})

	testWithAbort('changed delivers only the changed fields', ({ signal }) => {
		const c = makeCollection()
		c.insert(thing('a', { rank: 1 }))
		const cb = spyCallbacks()
		c.observeChanges(cb, undefined, { signal: signal })
		c.update('a' as any, { $set: { rank: 2 } })
		expect(cb.changed).toHaveBeenCalledWith(id('a'), { rank: 2 })
	})

	testWithAbort('removed delivers the id', ({ signal }) => {
		const c = makeCollection()
		c.insert(thing('a'))
		const cb = spyCallbacks()
		c.observeChanges(cb, undefined, { signal: signal })
		c.remove('a' as any)
		expect(cb.removed).toHaveBeenCalledWith(id('a'))
	})
})

describe('observe windowing (sort/skip/limit)', () => {
	function changesSpy(): ObserveChangesCallbacks<Thing> & {
		added: jest.Mock
		changed: jest.Mock
		removed: jest.Mock
	} {
		return { added: jest.fn(), changed: jest.fn(), removed: jest.fn() } as any
	}
	const addedIds = (cb: { added: jest.Mock }) => cb.added.mock.calls.map((c) => String(c[0])).sort()
	const removedIds = (cb: { removed: jest.Mock }) => cb.removed.mock.calls.map((c) => String(c[0])).sort()

	testWithAbort('initial snapshot publishes only the first N (ordered by _id when no sort)', ({ signal }) => {
		const c = makeCollection()
		c.insert(thing('c'))
		c.insert(thing('a'))
		c.insert(thing('b'))
		const cb = changesSpy()
		c.observeChanges(cb, {}, { limit: 2, signal: signal })
		expect(addedIds(cb)).toEqual(['a', 'b'])
	})

	testWithAbort('sort spec orders the window (with _id tie-break)', ({ signal }) => {
		const c = makeCollection()
		c.insert(thing('a', { rank: 5 }))
		c.insert(thing('c', { rank: 1 }))
		c.insert(thing('b', { rank: 1 }))
		const cb = changesSpy()
		c.observeChanges(cb, {}, { sort: { rank: 1 }, limit: 2, signal: signal })
		// b and c tie on rank → _id breaks the tie (b before c); a (rank 5) is excluded
		expect(addedIds(cb)).toEqual(['b', 'c'])
	})

	testWithAbort('skip offsets the window', ({ signal }) => {
		const c = makeCollection()
		for (const s of ['a', 'b', 'c', 'd']) c.insert(thing(s))
		const cb = changesSpy()
		c.observeChanges(cb, {}, { skip: 1, limit: 2, signal: signal })
		expect(addedIds(cb)).toEqual(['b', 'c'])
	})

	testWithAbort('live insert into the window evicts the boundary doc (added + removed)', ({ signal }) => {
		const c = makeCollection()
		c.insert(thing('b'))
		c.insert(thing('d'))
		const cb = changesSpy()
		c.observeChanges(cb, {}, { limit: 2, signal: signal })
		cb.added.mockClear()

		// 'a' sorts before both → enters the window, evicting the boundary doc 'd'
		c.insert(thing('a'))
		expect(addedIds(cb)).toEqual(['a'])
		expect(removedIds(cb)).toEqual(['d'])
	})

	testWithAbort('live remove of a windowed doc backfills the next matching doc (removed + added)', ({ signal }) => {
		const c = makeCollection()
		for (const s of ['a', 'b', 'c']) c.insert(thing(s))
		const cb = changesSpy()
		c.observeChanges(cb, {}, { limit: 2, signal: signal }) // window: a, b
		cb.added.mockClear()

		c.remove('a' as any)
		expect(removedIds(cb)).toEqual(['a'])
		expect(addedIds(cb)).toEqual(['c']) // c backfills the freed slot
	})

	testWithAbort('changes to out-of-window docs emit nothing', ({ signal }) => {
		const c = makeCollection()
		for (const s of ['a', 'b']) c.insert(thing(s))
		c.insert(thing('z', { rank: 1 }))
		const cb = changesSpy()
		c.observeChanges(cb, {}, { limit: 2, signal: signal }) // window: a, b
		cb.added.mockClear()

		c.update('z' as any, { $set: { rank: 9 } })
		expect(cb.added).not.toHaveBeenCalled()
		expect(cb.changed).not.toHaveBeenCalled()
		expect(cb.removed).not.toHaveBeenCalled()
	})
})

describe('observerDeliveryScheduler', () => {
	testWithAbort('feed-driven deliveries are routed through the scheduler', ({ signal }) => {
		const scheduled: Array<() => void> = []
		const c = new InMemoryMongoCollection<Thing>('things', {
			observerDeliveryScheduler: (fn) => scheduled.push(fn),
		})
		const added = jest.fn()
		c.observe({ added }, undefined, { signal: signal })

		c.insert(thing('a'))
		// Not delivered synchronously...
		expect(added).not.toHaveBeenCalled()
		// ...until the scheduled task runs
		scheduled.forEach((fn) => fn())
		expect(added).toHaveBeenCalledTimes(1)
	})
})
