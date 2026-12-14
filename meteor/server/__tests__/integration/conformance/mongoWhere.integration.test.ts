/**
 * Conformance: `mongoWhere` (the in-memory query matcher) vs real MongoDB `find`.
 * Driven through {@link InMemoryMongoCollection} so it exercises the production mock read path.
 */
import { MongoClient } from 'mongodb'
import { connectSharedMongoClient } from '../_integrationDb'
import { ConformanceCase, runConformanceTable, SeedDoc } from './_harness'

const scalars: SeedDoc[] = [
	{ _id: 'a', name: 'abc', rank: 0 },
	{ _id: 'b', name: 'abc', rank: 1 },
	{ _id: 'c', name: 'abcd', rank: 2 },
	{ _id: 'd', name: 'xyz', rank: 3 },
]
const withArrays: SeedDoc[] = [
	{ _id: 'a', tags: ['x', 'y'] },
	{ _id: 'b', tags: ['y', 'z'] },
	{ _id: 'c', tags: [] },
	{ _id: 'd', tags: ['x'] },
]
const withObjects: SeedDoc[] = [
	{ _id: 'a', meta: { x: 1 }, nested: { a: 1 } },
	{ _id: 'b', meta: { x: 2 }, nested: { a: 2 } },
	{ _id: 'c', meta: { x: 1 }, nested: { a: 1 } },
]
const objArrays: SeedDoc[] = [
	{ _id: 'a', objs: [{ kind: 'apple' }, { kind: 'banana' }] },
	{ _id: 'b', objs: [{ kind: 'cherry' }] },
	{ _id: 'c', objs: [{ kind: 'apple' }] },
]
const withMissing: SeedDoc[] = [{ _id: 'a', val: 1 }, { _id: 'b' }, { _id: 'c', val: 3 }]

const cases: ConformanceCase[] = [
	{ kind: 'where', name: 'match-all {}', seed: scalars, query: {} },
	{ kind: 'where', name: 'implicit equality on string', seed: scalars, query: { name: 'abc' } },
	{ kind: 'where', name: 'equality by _id', seed: scalars, query: { _id: 'c' } },
	{ kind: 'where', name: '$eq on a scalar', seed: scalars, query: { rank: { $eq: 2 } } },
	{
		kind: 'where',
		name: '$eq on an embedded object (deep equality)',
		seed: withObjects,
		query: { meta: { $eq: { x: 1 } } },
	},
	{
		kind: 'where',
		name: '$ne on an embedded object (deep equality)',
		seed: withObjects,
		query: { meta: { $ne: { x: 1 } } },
	},
	{ kind: 'where', name: '$ne on a scalar', seed: scalars, query: { name: { $ne: 'abc' } } },
	{ kind: 'where', name: '$in on a scalar field', seed: scalars, query: { name: { $in: ['abc', 'xyz'] } } },
	{ kind: 'where', name: '$in matching an ARRAY field element', seed: withArrays, query: { tags: { $in: ['x'] } } },
	{ kind: 'where', name: '$nin against an ARRAY field', seed: withArrays, query: { tags: { $nin: ['x'] } } },
	{
		kind: 'where',
		name: '$all matching an ARRAY field (order-independent)',
		seed: withArrays,
		query: { tags: { $all: ['y', 'x'] } },
	},
	{
		kind: 'where',
		name: '$all with empty list matches nothing',
		seed: withArrays,
		query: { tags: { $all: [] } },
	},
	{
		kind: 'where',
		name: '$all on a scalar field',
		seed: scalars,
		query: { name: { $all: ['abc'] } },
	},
	{
		kind: 'where',
		name: '$all matching an array field by exact array value',
		seed: withArrays,
		query: { tags: { $all: [['x', 'y']] } },
	},
	{
		kind: 'where',
		name: '$all on an array of embedded objects',
		seed: objArrays,
		query: { objs: { $all: [{ kind: 'banana' }, { kind: 'apple' }] } },
	},
	{
		kind: 'where',
		name: '$all with non-array operand is rejected',
		seed: withArrays,
		query: { tags: { $all: 'x' as any } },
		expectation: { status: 'bothThrow', reason: '$all needs an array' },
	},
	{ kind: 'where', name: '$gt', seed: scalars, query: { rank: { $gt: 1 } } },
	{ kind: 'where', name: '$gte', seed: scalars, query: { rank: { $gte: 1 } } },
	{ kind: 'where', name: '$lt', seed: scalars, query: { rank: { $lt: 2 } } },
	{ kind: 'where', name: '$lte', seed: scalars, query: { rank: { $lte: 2 } } },
	// Multiple operators on one field must AND together (MongoDB applies them all).
	{ kind: 'where', name: 'range $gte + $lte on one field', seed: scalars, query: { rank: { $gte: 1, $lte: 2 } } },
	{ kind: 'where', name: 'range $gt + $lt on one field', seed: scalars, query: { rank: { $gt: 0, $lt: 3 } } },
	{
		kind: 'where',
		name: '$exists + $ne combined on one field',
		seed: withMissing,
		query: { val: { $exists: true, $ne: 1 } },
	},
	{ kind: 'where', name: '$exists: true', seed: withMissing, query: { val: { $exists: true } } },
	{ kind: 'where', name: '$exists: false', seed: withMissing, query: { val: { $exists: false } } },
	{
		kind: 'where',
		name: '$elemMatch on an array of objects',
		seed: objArrays,
		query: { objs: { $elemMatch: { kind: 'apple' } } },
	},
	{ kind: 'where', name: '$or', seed: scalars, query: { $or: [{ name: 'abc' }, { rank: 3 }] } },
	{ kind: 'where', name: '$and', seed: scalars, query: { $and: [{ name: 'abc' }, { rank: { $gte: 1 } }] } },
	{ kind: 'where', name: '$not wrapping $gt', seed: scalars, query: { rank: { $not: { $gt: 1 } } } },
	{ kind: 'where', name: 'dot-notation into nested object', seed: withObjects, query: { 'nested.a': 1 } },
	// Dot-notation whose path runs THROUGH an array matches when any element satisfies the remainder.
	{
		kind: 'where',
		name: 'dot-notation through an array (any element)',
		seed: objArrays,
		query: { 'objs.kind': 'apple' },
	},
	{
		kind: 'where',
		name: 'dot-notation through an array (no element matches)',
		seed: objArrays,
		query: { 'objs.kind': 'durian' },
	},

	// `$regex` is what the device-trigger filter chains compile label/name filters down to, so the
	// in-memory matcher has to agree with real mongo on it.
	{ kind: 'where', name: '$regex anchored', seed: scalars, query: { name: { $regex: '^abc' } } },
	{ kind: 'where', name: '$regex substring', seed: scalars, query: { name: { $regex: 'bc' } } },
	{ kind: 'where', name: '$regex alternation', seed: scalars, query: { name: { $regex: 'abcd|xyz' } } },
	{ kind: 'where', name: '$regex no match', seed: scalars, query: { name: { $regex: 'nope' } } },
	{
		kind: 'where',
		name: '$regex is case-sensitive by default',
		seed: scalars,
		query: { name: { $regex: 'ABC' } },
	},
	{
		kind: 'where',
		name: '$regex with $options: i',
		seed: scalars,
		query: { name: { $regex: 'ABC', $options: 'i' } },
	},
	{
		kind: 'where',
		name: '$regex combined with another operator on the same field',
		seed: scalars,
		query: { name: { $regex: '^abc', $ne: 'abcd' } },
	},
	{
		kind: 'where',
		name: '$regex matches any element of an array field',
		seed: withArrays,
		query: { tags: { $regex: 'x' } },
	},
	{ kind: 'where', name: '$regex does not match non-string values', seed: scalars, query: { rank: { $regex: '1' } } },
	{
		kind: 'where',
		name: '$regex does not match a missing field',
		seed: withMissing,
		query: { val: { $regex: '.*' } },
	},
	{
		kind: 'where',
		name: '$regex RegExp with $options: i',
		seed: scalars,
		query: { name: { $regex: /ABC/, $options: 'i' } },
	},
	{
		kind: 'where',
		name: '$regex RegExp with flags and $options is rejected',
		seed: scalars,
		query: { name: { $regex: /ABC/m, $options: 'i' } },
		expectation: { status: 'bothThrow', reason: 'options set in both $regex and $options' },
	},
	{
		kind: 'where',
		name: '$regex with unsupported $options: g is rejected',
		seed: scalars,
		query: { name: { $regex: 'abc', $options: 'g' } },
		expectation: { status: 'bothThrow', reason: 'invalid flag in regex options: g' },
	},
	{
		kind: 'where',
		name: '$regex with $options: x ignores whitespace and comments',
		seed: scalars,
		query: { name: { $regex: '^ a b c # a comment\n d', $options: 'x' } },
	},
	{
		kind: 'where',
		name: '$regex with $options: x keeps escaped whitespace and character classes',
		seed: [...scalars, { _id: 'e', name: 'ab c' }, { _id: 'f', name: 'ab  c' }],
		query: { name: { $regex: '^ab\\ [ ] c$', $options: 'x' } },
	},
	{ kind: 'where', name: 'bare RegExp field value', seed: scalars, query: { name: /^abc/ } },
	{ kind: 'where', name: 'bare RegExp field value, case-insensitive', seed: scalars, query: { name: /ABC/i } },
	{
		kind: 'where',
		name: '$options without $regex is rejected',
		seed: scalars,
		query: { name: { $options: 'i' } },
		expectation: { status: 'bothThrow', reason: 'Operand "$options" requires a sibling "$regex"' },
	},

	// Operators the in-memory matcher deliberately does NOT implement: it must throw (loud), not silently
	// mis-match. Real mongo supports these, so we only assert the in-memory side throws.
	{
		kind: 'where',
		name: 'UNSUPPORTED $size throws',
		seed: withArrays,
		query: { tags: { $size: 2 } },
		expectation: { status: 'inMemoryThrows', reason: 'Operand "$size" is not implemented' },
	},
	{
		kind: 'where',
		name: 'UNSUPPORTED $type throws',
		seed: scalars,
		query: { rank: { $type: 'number' } },
		expectation: { status: 'inMemoryThrows', reason: 'Operand "$type" is not implemented' },
	},
	{
		kind: 'where',
		name: 'UNSUPPORTED top-level $nor throws',
		seed: scalars,
		query: { $nor: [{ name: 'abc' }] },
		expectation: { status: 'inMemoryThrows', reason: 'Operand "$nor" is not implemented' },
	},
]

describe('conformance: mongoWhere vs real MongoDB', () => {
	let client: MongoClient
	beforeAll(async () => {
		client = await connectSharedMongoClient()
	}, 120000)
	afterAll(async () => {
		await client?.close()
	})

	runConformanceTable(() => client, cases)
})
