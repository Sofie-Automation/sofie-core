// Generate TypeScript types for every message in the merged AsyncAPI schema.
// AsyncAPI payloads are JSON Schema, so each schema with a title is compiled to a type of that name by json-schema-to-typescript.
// $refs have already been resolved by merge-schemas.mjs, so this works on plain objects.
import { compile } from 'json-schema-to-typescript'
import fs from 'fs/promises'
import * as path from 'path'
import * as prettier from 'prettier'
import YAML from 'yaml'

const INPUT_FILE = path.resolve('src/generated/asyncapi.yaml')
const OUTPUT_FILE = path.resolve('src/generated/schema.ts')

const BANNER =
	'/* eslint-disable */\n/**\n * This file was automatically generated using json-schema-to-typescript.\n * DO NOT MODIFY IT BY HAND. Instead, modify the source AsyncAPI schema files,\n * and run "yarn generate-schema-types" to regenerate this file.\n */\n'

/** Enum members which don't follow the usual naming, kept because they are part of the published api */
const ENUM_MEMBER_NAMES = {
	'SubscriptionName.packages': 'RESERVED_PACKAGES',
	'ActivePlaylistTimingMode.forward-time': 'FORWARD_MINUS_TIME',
	'ActivePlaylistTimingMode.back-time': 'BACK_MINUS_TIME',
}

function enumMemberName(enumName, value) {
	const override = ENUM_MEMBER_NAMES[`${enumName}.${value}`]
	if (override) return override
	if (typeof value === 'number') return `NUMBER_${value}`
	return value
		.replace(/([a-z0-9])([A-Z])/g, '$1_$2')
		.replace(/[^A-Za-z0-9]+/g, '_')
		.toUpperCase()
}

/** The schemas which become named types, by title */
const definitions = new Map()

/** Descriptions of the enums, by title. This is the first one found, as it can be overridden wherever the enum is used */
const enumDescriptions = new Map()

function define(name, schema) {
	const existing = definitions.get(name)
	if (existing && JSON.stringify(existing) !== JSON.stringify(schema))
		throw new Error(`Multiple different schemas have the title "${name}"`)
	definitions.set(name, schema)
}

/** Combine an allOf into a single object schema. The title and description of the outer schema are used */
function flattenAllOf({ allOf, ...schema }) {
	if (!allOf) return schema

	const parts = [...allOf.map(flattenAllOf), schema]
	return {
		...schema,
		type: 'object',
		properties: Object.assign({}, ...parts.map((part) => part.properties)),
		required: [...new Set(parts.flatMap((part) => part.required ?? []))],
	}
}

/**
 * Convert a schema into the form to be compiled where it is used.
 * Anything which should be a named type is added to `definitions`, and replaced by a reference to that type.
 */
function convert(rawSchema) {
	const { title, examples: _examples, ...schema } = flattenAllOf(rawSchema)

	if (schema.enum) {
		if (!title) throw new Error(`Enum is missing a title: ${JSON.stringify(schema.enum)}`)

		const { const: constValue, description, ...enumSchema } = schema
		define(title, {
			...enumSchema,
			tsEnumNames: schema.enum.map((value) => enumMemberName(title, value)),
		})
		if (description && !enumDescriptions.has(title)) enumDescriptions.set(title, description)
		return {
			description,
			tsType: constValue === undefined ? title : `${title}.${enumMemberName(title, constValue)}`,
		}
	}

	if (schema.properties) {
		schema.properties = Object.fromEntries(
			Object.entries(schema.properties).map(([name, property]) => [name, convert(property)])
		)
	}
	if (schema.items) {
		schema.items = convert(schema.items)
		// A named type has its own description, so doesn't need it repeating on the array
		if (schema.items.tsType) delete schema.items.description
	}
	if (schema.oneOf) schema.oneOf = schema.oneOf.map(convert)

	if (schema.properties) {
		if (!title) throw new Error(`Object is missing a title: ${Object.keys(schema.properties).join(', ')}`)

		define(title, schema)
		return { description: schema.description, tsType: title }
	}

	// Without any constraints, or any known properties, this is arbitrary data
	if (!schema.oneOf && !('const' in schema) && (!schema.type || schema.type === 'object'))
		return { description: schema.description, tsType: 'any' }

	return schema
}

const doc = YAML.parse(await fs.readFile(INPUT_FILE, 'utf-8'))

const unions = []
const serverMessages = new Set()
for (const [channelName, channel] of Object.entries(doc.channels)) {
	for (const operation of [channel.publish, channel.subscribe]) {
		if (!operation) continue

		const names = (operation.message.oneOf ?? [operation.message]).map((message) => convert(message.payload).tsType)

		if (operation === channel.subscribe) names.forEach((name) => serverMessages.add(name))
		if (names.length > 1) {
			const unionName = channelName[0].toUpperCase() + channelName.slice(1)
			unions.push(`export type ${unionName} = ${names.join(' | ')}`)
		}
	}
}
// A union of every message which can be sent by the server
unions.push(`export type Slash = ${[...serverMessages].sort().join(' | ')}`)

const types = []
for (const [name, schema] of definitions) {
	types.push(
		await compile({ description: enumDescriptions.get(name), ...schema }, name, {
			additionalProperties: false, // Don't add an index signature to objects which allow additional properties
			bannerComment: '',
			enableConstEnums: false,
			format: false,
			ignoreMinAndMaxItems: true,
			unknownAny: false,
		})
	)
}

// Format with Prettier before writing:
const prettierConfig = await prettier.resolveConfig(OUTPUT_FILE)
const formatted = await prettier.format([BANNER, ...types, ...unions].join('\n\n'), {
	...prettierConfig,
	filepath: OUTPUT_FILE,
})
await fs.writeFile(OUTPUT_FILE, formatted)

console.log(`Schema types written to ${OUTPUT_FILE}`)
