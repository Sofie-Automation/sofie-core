/**
 * Renders an AsyncAPI message payload as a collapsible schema tree, with its examples alongside.
 * Used by the generated Live Status Gateway API docs (see packages/live-status-gateway-api/scripts/gendocs.mjs).
 * This only handles the subset of JSON Schema used by our schemas, with all $refs already resolved.
 */
import React from 'react'
import CodeBlock from '@theme/CodeBlock'
import Tabs from '@theme/Tabs'
import TabItem from '@theme/TabItem'
import styles from './styles.module.css'

function variantsOf(schema) {
	return schema.oneOf ?? schema.anyOf
}

function isNullType(schema) {
	return schema?.type === 'null'
}

/** Split a `oneOf: [X, null]` into X, with a flag, as that is how nullable values are described */
function unwrapNullable(schema) {
	const variants = variantsOf(schema)
	if (variants?.some(isNullType)) {
		const rest = variants.filter((v) => !isNullType(v))
		const inner =
			rest.length === 1
				? { ...rest[0], description: schema.description ?? rest[0].description }
				: { ...schema, oneOf: rest, anyOf: undefined }
		return { schema: inner, nullable: true }
	}
	if (Array.isArray(schema.type) && schema.type.includes('null')) {
		const types = schema.type.filter((t) => t !== 'null')
		return { schema: { ...schema, type: types.length === 1 ? types[0] : types }, nullable: true }
	}
	return { schema, nullable: false }
}

/** Collect the properties of an object schema, flattening any allOf */
function collectProperties(schema) {
	const properties = {}
	const required = new Set()
	const visit = (s) => {
		for (const part of s.allOf ?? []) visit(part)
		Object.assign(properties, s.properties)
		for (const name of s.required ?? []) required.add(name)
	}
	visit(schema)
	return { properties, required }
}

function isRecord(schema) {
	return !schema.properties && typeof schema.additionalProperties === 'object'
}

/** Whether a schema has anything to show nested beneath it */
function hasChildren(schema) {
	if (schema.properties || schema.allOf || isRecord(schema)) return true
	if (schema.items) return hasChildren(unwrapNullable(schema.items).schema)
	const variants = variantsOf(schema)
	return !!variants && variants.length > 1
}

function typeLabel(schema) {
	const { schema: s, nullable } = unwrapNullable(schema)
	if (nullable) return typeLabel(s)

	if ('const' in s) return typeof s.const
	const variants = variantsOf(s)
	if (variants) return variants.map(typeLabel).join(' | ')
	if (s.items) {
		const items = typeLabel(s.items)
		return items.includes('|') ? `(${items})[]` : `${items}[]`
	}
	if (s.properties || s.allOf) return s.title ?? 'object'
	if (isRecord(s)) return `Record<string, ${typeLabel(s.additionalProperties)}>`

	const type = Array.isArray(s.type) ? s.type.join(' | ') : s.type
	if (!type) return s.enum ? 'string' : 'any'
	return s.format ? `${type} <${s.format}>` : type
}

/** Render text, with `code` spans */
function Text({ text }) {
	return String(text)
		.split(/(`[^`]+`)/)
		.map((part, i) => (part.startsWith('`') && part.endsWith('`') ? <code key={i}>{part.slice(1, -1)}</code> : part))
}

function Value({ value }) {
	return <code>{JSON.stringify(value)}</code>
}

function Qualifiers({ schema }) {
	const items = []
	if ('const' in schema) {
		items.push(
			<>
				Constant value: <Value value={schema.const} />
			</>
		)
	} else if (schema.enum) {
		items.push(
			<>
				Possible values:{' '}
				{schema.enum.map((value, i) => (
					<React.Fragment key={i}>
						{i > 0 && ', '}
						<Value value={value} />
					</React.Fragment>
				))}
			</>
		)
	}
	if ('default' in schema) {
		items.push(
			<>
				Default value: <Value value={schema.default} />
			</>
		)
	}
	if (schema.minimum !== undefined) items.push(<>Minimum: {schema.minimum}</>)
	if (schema.minItems !== undefined || schema.maxItems !== undefined) {
		const min = schema.minItems
		const max = schema.maxItems
		items.push(<>{min === max ? `Exactly ${min} items` : `Items: ${min ?? 0} to ${max ?? '∞'}`}</>)
	}
	if (!items.length) return null
	return (
		<div className={styles.qualifiers}>
			{items.map((item, i) => (
				<div key={i}>{item}</div>
			))}
		</div>
	)
}

function Description({ schema }) {
	return (
		<>
			{schema.description && (
				<div className={styles.description}>
					<Text text={schema.description} />
				</div>
			)}
			<Qualifiers schema={schema} />
		</>
	)
}

function PropertyHeader({ name, schema, required, nullable }) {
	return (
		<span className={styles.header}>
			<strong className={styles.name}>{name}</strong>
			<span className={styles.type}>{typeLabel(schema)}</span>
			{required && <span className={styles.required}>required</span>}
			{nullable && <span className={styles.nullable}>nullable</span>}
		</span>
	)
}

function Property({ name, schema: rawSchema, required }) {
	const { schema, nullable } = unwrapNullable(rawSchema)
	const header = <PropertyHeader name={name} schema={schema} required={required} nullable={nullable} />

	if (!hasChildren(schema)) {
		return (
			<li className={styles.item}>
				{header}
				<Description schema={schema} />
			</li>
		)
	}

	return (
		<li className={styles.item}>
			<details className={styles.details}>
				<summary className={styles.summary}>{header}</summary>
				<Description schema={schema} />
				<SchemaChildren schema={schema} />
			</details>
		</li>
	)
}

function Properties({ schema }) {
	const { properties, required } = collectProperties(schema)
	return (
		<ul className={styles.list}>
			{Object.entries(properties).map(([name, property]) => (
				<Property key={name} name={name} schema={property} required={required.has(name)} />
			))}
			{isRecord(schema) && <Property name="[key: string]" schema={schema.additionalProperties} />}
		</ul>
	)
}

function Variants({ variants }) {
	return (
		<div className={styles.variants}>
			<span className={styles.variantsLabel}>one of</span>
			<Tabs className={styles.tabs}>
				{variants.map((variant, i) => {
					const label = variant.title ?? ('const' in variant ? JSON.stringify(variant.const) : typeLabel(variant))
					return (
						<TabItem key={i} value={String(i)} label={label}>
							<Description schema={variant} />
							<SchemaChildren schema={variant} />
						</TabItem>
					)
				})}
			</Tabs>
		</div>
	)
}

/** Render whatever is nested within a schema: its properties, the variants of a oneOf, or the items of an array */
function SchemaChildren({ schema: rawSchema }) {
	const { schema } = unwrapNullable(rawSchema)

	if (schema.items) {
		const { schema: items } = unwrapNullable(schema.items)
		if (!hasChildren(items)) return null
		return (
			<div className={styles.array}>
				<span className={styles.bracket}>Array [</span>
				<SchemaChildren schema={items} />
				<span className={styles.bracket}>]</span>
			</div>
		)
	}

	const variants = variantsOf(schema)
	if (variants && variants.length > 1) return <Variants variants={variants} />

	if (schema.properties || schema.allOf || isRecord(schema)) return <Properties schema={schema} />
	return null
}

function Examples({ examples }) {
	if (!examples?.length) return null
	const render = (example) => <CodeBlock language="json">{JSON.stringify(example, null, 2)}</CodeBlock>

	return (
		<div className={styles.examples}>
			<div className={styles.panelTitle}>Example</div>
			{examples.length === 1 ? (
				render(examples[0])
			) : (
				<Tabs>
					{examples.map((example, i) => (
						<TabItem key={i} value={String(i)} label={`Example ${i + 1}`}>
							{render(example)}
						</TabItem>
					))}
				</Tabs>
			)}
		</div>
	)
}

export default function AsyncApiMessage({ message }) {
	const { payload, examples } = message
	return (
		<div className={styles.message}>
			<div className={styles.schema}>
				<div className={styles.panelTitle}>
					Payload
					{payload.title && <span className={styles.type}>{payload.title}</span>}
				</div>
				<Description schema={payload} />
				<SchemaChildren schema={payload} />
			</div>
			<Examples examples={examples} />
		</div>
	)
}
