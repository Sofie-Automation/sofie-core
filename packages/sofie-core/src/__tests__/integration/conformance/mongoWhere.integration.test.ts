import { describe, beforeAll, afterAll } from 'vitest'
/**
 * Conformance: `mongoWhere` (the in-memory query matcher) vs real MongoDB `find`.
 * Driven through {@link InMemoryMongoCollection} so it exercises the production mock read path.
 */
import type { MongoClient } from 'mongodb'
import { connectSharedMongoClient } from '../_integrationDb.js'
import { type ConformanceCase, runConformanceTable, type SeedDoc } from './_harness.js'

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

	{ kind: 'where', name: '$size', seed: withArrays, query: { tags: { $size: 2 } } },
	{ kind: 'where', name: '$size: 0', seed: withArrays, query: { tags: { $size: 0 } } },
	{ kind: 'where', name: '$type with the number alias', seed: scalars, query: { rank: { $type: 'number' } } },
	{ kind: 'where', name: '$type with a string alias', seed: scalars, query: { name: { $type: 'string' } } },
	{ kind: 'where', name: '$all', seed: withArrays, query: { tags: { $all: ['x', 'y'] } } },
	{ kind: 'where', name: '$all with a single value', seed: withArrays, query: { tags: { $all: ['x'] } } },
	{ kind: 'where', name: 'top-level $nor', seed: scalars, query: { $nor: [{ name: 'abc' }] } },
	{ kind: 'where', name: '$mod', seed: scalars, query: { rank: { $mod: [2, 1] } } },

	// Cases where the old hand-rolled matcher disagreed with MongoDB
	{
		kind: 'where',
		name: 'implicit equality matching an ARRAY field element',
		seed: withArrays,
		query: { tags: 'x' },
	},
	{ kind: 'where', name: 'equality with null matches a missing field', seed: withMissing, query: { val: null } },
	{ kind: 'where', name: '$eq null matches a missing field', seed: withMissing, query: { val: { $eq: null } } },
	{ kind: 'where', name: '$ne null excludes a missing field', seed: withMissing, query: { val: { $ne: null } } },
	{
		kind: 'where',
		name: '$in with null matches a missing field',
		seed: withMissing,
		query: { val: { $in: [null, 3] } },
	},
	{
		kind: 'where',
		name: 'comparisons never match values of another type',
		seed: [...scalars, { _id: 'e', name: 'num', rank: '5' }],
		query: { rank: { $gt: 1 } },
	},
	{
		kind: 'where',
		name: 'embedded document equality is sensitive to key order',
		seed: [
			{ _id: 'a', meta: { x: 1, y: 2 } },
			{ _id: 'b', meta: { y: 2, x: 1 } },
		],
		query: { meta: { x: 1, y: 2 } },
	},
	// Only +Infinity: the in-memory collection's clone turns a stored -Infinity into null
	...(['$gte', '$lte', '$gt', '$lt'] as const).map((op): ConformanceCase => ({
		kind: 'where',
		name: `${op} Infinity at the boundary`,
		seed: [
			{ _id: 'a', v: Infinity },
			{ _id: 'b', v: 5 },
		],
		query: { v: { [op]: Infinity } },
	})),
	{
		kind: 'where',
		name: '$eq with a regex matches a stored regex by pattern and flags',
		seed: [
			{ _id: 'a', p: /a/ },
			{ _id: 'b', p: /b/ },
			{ _id: 'c', p: 'a' },
			{ _id: 'd', p: /a/i },
		],
		query: { p: { $eq: /a/ } },
	},
	...(['$gt', '$gte', '$lt', '$lte'] as const).map((op): ConformanceCase => ({
		kind: 'where',
		name: `${op} with an array operand compares arrays`,
		seed: [
			{ _id: 'a', s: [2] },
			{ _id: 'b', s: [0] },
			{ _id: 'c', s: 2 },
			{ _id: 'd', s: [[2]] },
			{ _id: 'e', s: [] },
			{ _id: 'f', s: [1] },
			{ _id: 'g', s: [1, 5] },
			{ _id: 'h' },
		],
		query: { s: { [op]: [1] } },
	})),
	{
		kind: 'where',
		name: '$elemMatch with operators on scalar elements',
		seed: [
			{ _id: 'a', nums: [1, 5] },
			{ _id: 'b', nums: [3] },
		],
		query: { nums: { $elemMatch: { $gt: 2, $lt: 4 } } },
	},
	{
		kind: 'where',
		name: '$elemMatch on fields skips scalar elements',
		seed: [
			{ _id: 'a', objs: [1, { kind: 'apple' }] },
			{ _id: 'b', objs: [1, { kind: 'banana' }] },
		],
		query: { objs: { $elemMatch: { kind: 'apple' } } },
	},
	{
		kind: 'where',
		name: 'range on an array field may match different elements',
		seed: [
			{ _id: 'a', nums: [1, 5] },
			{ _id: 'b', nums: [3] },
			{ _id: 'c', nums: [0] },
		],
		query: { nums: { $gt: 2, $lt: 4 } },
	},

	// Operators the in-memory matcher deliberately does NOT implement: it must throw (loud), not silently
	// mis-match. Real mongo supports these, so we only assert the in-memory side throws.
	{
		kind: 'where',
		name: 'UNSUPPORTED $where throws',
		seed: scalars,
		query: { $where: 'true' },
		expectation: { status: 'inMemoryThrows', reason: 'Operand "$where" is not implemented' },
	},
	{
		kind: 'where',
		name: 'UNSUPPORTED $bitsAllSet throws',
		seed: scalars,
		query: { rank: { $bitsAllSet: 1 } },
		expectation: { status: 'inMemoryThrows', reason: 'Operand "$bitsAllSet" is not implemented' },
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
