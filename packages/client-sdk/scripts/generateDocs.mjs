// Writes the Client SDK pages of the Sofie docs from this package: the introduction from the README, the API from the doc comments.
// The pages are committed, so versioned docs keep them: run this after changing the README or the public API.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Application, Comment, CommentTag, Converter, ReflectionKind } from 'typedoc'
import { MarkdownPageEvent } from 'typedoc-plugin-markdown'

class DocsGenerator {
	repoRoot = fileURLToPath(new URL('../../../', import.meta.url))
	packageDir = fileURLToPath(new URL('../', import.meta.url))
	docsDir = fileURLToPath(new URL('../../documentation/docs/client-sdk/', import.meta.url))
	apiDir = `${this.docsDir}api/`
	/**
	 * The API pages are written here first, then synced into apiDir: a running docs server only sees the files that really changed.
	 * Otherwise it would also see the pages mergePages deletes, and fail on them.
	 */
	stagingDir = `${mkdtempSync(join(tmpdir(), 'client-sdk-docs-'))}/`
	editBaseUrl = 'https://github.com/Sofie-Automation/sofie-core/edit/main/'

	/** The sidebar groups, in order. */
	categories = ['Client', 'Structures', 'Managers', 'Snapshots', 'Enums', 'Options and types']
	/** The guide each category opens on, by the doc id it is written to. */
	categoryGuides = new Map([['Snapshots', 'client-sdk/snapshots']])
	clientNames = new Set([
		'SofieClient',
		'SofieActionError',
		'SofieClientOptions',
		'RestApiOptions',
		'LsgApiOptions',
		'LsgWebSocket',
		'ClientEvents',
	])
	/** Only these are created by consumers: other constructors are hidden. */
	constructibleNames = new Set(['SofieClient'])
	/** Pages folded into another page as its sections, by the page they go into: closely related types read better together. */
	mergedPages = new Map([['ListenOptions', ['ClientListenOptions', 'ClientUnlistenOptions']]])
	/** The page each reflection was written to, relative to the api folder, collected while the pages are written. */
	pageUrls = new Map()

	/** The sidebar entries of the API pages, by category, collected while the pages are written. */
	sidebarEntries = new Map(this.categories.map((category) => [category, []]))

	async run() {
		this.writeIntro()
		this.writeGuide('snapshots.md', { slug: '/client-sdk/snapshots' })
		try {
			await this.writeApi()
			this.writeSidebar()
			this.syncApi()
		} finally {
			rmSync(this.stagingDir, { recursive: true, force: true })
		}
	}

	writeIntro() {
		mkdirSync(this.docsDir, { recursive: true })
		const readme = readFileSync(`${this.packageDir}README.md`, 'utf8')
		writeFileSync(
			`${this.docsDir}intro.md`,
			this.frontMatter(
				{ sidebar_label: 'Introduction', sidebar_position: 0 },
				`${this.packageDir}README.md`,
				'Generated from packages/client-sdk/README.md: edit it there, never here.'
			) + readme
		)
	}

	/** Copies a guide from the package's docs folder, next to the intro. */
	writeGuide(fileName, fields) {
		const source = `${this.packageDir}docs/${fileName}`
		writeFileSync(
			`${this.docsDir}${fileName}`,
			this.frontMatter(
				fields,
				source,
				`Generated from packages/client-sdk/docs/${fileName}: edit it there, never here.`
			) + readFileSync(source, 'utf8')
		)
	}

	async writeApi() {
		const app = await Application.bootstrapWithPlugins({
			entryPoints: [`${this.packageDir}src/index.ts`, `${this.packageDir}src/react/index.ts`],
			tsconfig: `${this.packageDir}tsconfig.build.json`,
			plugin: ['typedoc-plugin-markdown'],
			out: this.stagingDir,
			readme: 'none',
			excludePrivate: true,
			excludeProtected: true,
			excludeInternal: true,
			disableGit: true,
			sourceLinkTemplate: '{path}',
			sort: ['alphabetical-ignoring-documents'],
			membersWithOwnFile: ['Class', 'Interface', 'Enum'],
			hidePageHeader: true,
			hideBreadcrumbs: true,
			entryFileName: 'index.md',
			useCodeBlocks: true,
			parametersFormat: 'table',
			classPropertiesFormat: 'table',
			interfacePropertiesFormat: 'table',
			typeAliasPropertiesFormat: 'table',
			enumMembersFormat: 'table',
			typeDeclarationFormat: 'table',
			indexFormat: 'table',
			tableColumnSettings: { hideInherited: true, hideOverrides: true, hideSources: true, leftAlignHeaders: true },
			pageTitleTemplates: { member: '{name}' },
			sanitizeComments: true,
			// Everything on the docs pages needs a description: a new undocumented public member fails this script, and CI.
			validation: { notExported: false, invalidLink: true, notDocumented: true },
		})
		app.converter.on(Converter.EVENT_RESOLVE_BEGIN, (context) => this.trimProject(context.project), 200)
		app.renderer.on(MarkdownPageEvent.END, (page) => this.finishPage(page))

		const project = await app.convert()
		if (!project) throw new Error('TypeDoc could not convert the package')
		// Validation only warns through the Node API, so any warning it adds counts as a failure here.
		const warningsBefore = app.logger.warningCount
		app.validate(project)
		if (app.logger.warningCount > warningsBefore || app.logger.hasErrors()) {
			throw new Error('Some public API has no description or a broken link: see the warnings above')
		}
		await app.generateOutputs(project)
		if (app.logger.hasErrors()) throw new Error('TypeDoc reported errors')
		this.mergePages()
	}

	/** Appends each merged page to the page it goes into, deletes its own file, and points every link at its section instead. */
	mergePages() {
		const apiDir = this.stagingDir
		const redirects = new Map()
		for (const [hostName, guestNames] of this.mergedPages) {
			const hostUrl = this.pageUrls.get(hostName)
			const hostFile = `${apiDir}${hostUrl}`
			let host = readFileSync(hostFile, 'utf8').trimEnd()
			for (const guestName of guestNames) {
				const guestUrl = this.pageUrls.get(guestName)
				const anchor = guestName.toLowerCase()
				const guestBody = readFileSync(`${apiDir}${guestUrl}`, 'utf8')
					// Drops the front matter and the do-not-edit note: the host page has its own.
					.replace(/^---\n[\s\S]*?\n---\n\n<!--[^\n]*-->\n\n/, '')
					// One level down, so each merged type is a section of the host page.
					.replace(/^(#{1,5}) /gm, '#$1 ')
					// Keeps the property anchors unique on the host page.
					.replace(/<a id="/g, `<a id="${anchor}-`)
				host += `\n\n***\n\n${guestBody.trimEnd()}`
				rmSync(`${apiDir}${guestUrl}`)
				redirects.set(guestUrl.split('/').pop(), `${hostUrl.split('/').pop()}#${anchor}`)
			}
			writeFileSync(hostFile, `${host}\n`)
		}

		for (const file of this.filesIn(apiDir)) {
			if (!file.endsWith('.md')) continue
			const path = `${apiDir}${file}`
			const contents = readFileSync(path, 'utf8')
			let updated = contents
			for (const [from, to] of redirects) updated = updated.replaceAll(`/${from})`, `/${to})`)
			if (updated !== contents) writeFileSync(path, updated)
		}
	}

	/** Hides what consumers don't use, and lists getters with the properties they read like. */
	trimProject(project) {
		for (const reflection of Object.values(project.reflections)) {
			if (!project.getReflectionById(reflection.id)) continue
			const isInternal = reflection.name.startsWith('_')
			const isHiddenConstructor =
				reflection.kindOf(ReflectionKind.Constructor) && !this.constructibleNames.has(reflection.parent?.name)
			// The gateway's raw message shapes: still exported, but the structures are what consumers read.
			const isGatewayShape = reflection.kindOf(ReflectionKind.Interface) && reflection.name.startsWith('Resolved')
			if (isInternal || isHiddenConstructor || isGatewayShape) {
				project.removeReflection(reflection)
				continue
			}
			if (reflection.kindOf(ReflectionKind.Accessor)) {
				reflection.comment ??= new Comment()
				reflection.comment.blockTags.push(new CommentTag('@group', [{ kind: 'text', text: 'Properties' }]))
			}
		}
	}

	/** Gives a page its URL, edit link and note, strips what repeats the signature, and adds it to the sidebar. */
	finishPage(page) {
		const isOverview = page.url === 'index.md'
		const name = page.model.name
		const category = isOverview ? undefined : this.categoryOf(page.model)
		const slug = isOverview ? '/client-sdk/overview' : `/client-sdk/${this.kebab(category)}/${this.kebab(name)}`
		const source = isOverview ? `${this.packageDir}src/index.ts` : page.model.sources?.[0]?.fullFileName
		this.pageUrls.set(name, page.url)

		const body = page.contents
			.replace(/^#{3,6} (Inherited from|Overrides|Implementation of)\n\n[^\n]*\n\n?/gm, '')
			.replace(/^#{3,6} Defined in\n\n[^\n]*\n\n?/gm, '')
			.replace(/^Defined in: [^\n]*\n\n?/gm, '')
			.replace(/^#{4,6} Get Signature\n\n/gm, '')
			// The signature already shows the return type: keep Returns only when it has a description.
			.replace(/^#{4,6} Returns\n\n[^\n]*\n\n?(?=#|\*\*\*|$)/gm, '')
			.replace(/^## Extends\n\n- `Base(Manager)?`[^\n]*\n\n/gm, '')
			.replace(/^\*\*\*\n\n(?=\*\*\*|##)/gm, '')
		page.contents =
			this.frontMatter(
				// A page outside the sidebar still shows it.
				this.inSidebar(page.model) ? { slug } : { slug, displayed_sidebar: 'clientSdk' },
				source,
				'Generated from the doc comments in packages/client-sdk/src: edit them there, never here.'
			) + body

		const isMerged = [...this.mergedPages.values()].some((guests) => guests.includes(name))
		if (category && this.inSidebar(page.model) && !isMerged) {
			const id = `client-sdk/api/${page.url.replace(/\.md$/, '')}`
			this.sidebarEntries.get(category).push({ type: 'doc', id, label: name })
		}
	}

	/** Writes the staged files that differ into apiDir, and deletes the files there that are no longer staged. */
	syncApi() {
		const staged = new Set(this.filesIn(this.stagingDir))
		for (const file of staged) {
			const contents = readFileSync(`${this.stagingDir}${file}`, 'utf8')
			const target = `${this.apiDir}${file}`
			if (existsSync(target) && readFileSync(target, 'utf8') === contents) continue
			mkdirSync(dirname(target), { recursive: true })
			writeFileSync(target, contents)
		}
		if (!existsSync(this.apiDir)) return
		for (const file of this.filesIn(this.apiDir)) {
			if (!staged.has(file)) rmSync(`${this.apiDir}${file}`)
		}
	}

	/** The files in a folder and its subfolders, relative to it. */
	filesIn(dir) {
		return readdirSync(dir, { recursive: true, withFileTypes: true })
			.filter((entry) => entry.isFile())
			.map((entry) => relative(dir, join(entry.parentPath, entry.name)))
	}

	writeSidebar() {
		const sidebar = [
			{ type: 'doc', id: 'client-sdk/api/index', label: 'Overview' },
			...this.categories
				.filter((category) => this.sidebarEntries.get(category).length)
				.map((category) => ({
					type: 'category',
					label: category,
					collapsed: category !== 'Client' && category !== 'Structures',
					...(this.categoryGuides.has(category) && {
						link: { type: 'doc', id: this.categoryGuides.get(category) },
					}),
					items: this.sidebarEntries.get(category).sort((a, b) => a.label.localeCompare(b.label)),
				})),
		]
		writeFileSync(
			`${this.stagingDir}typedoc-sidebar.cjs`,
			`// Generated by packages/client-sdk/scripts/generateDocs.mjs: never edit by hand.\nmodule.exports = ${JSON.stringify(sidebar, null, '\t')}\n`
		)
	}

	categoryOf(reflection) {
		if (reflection.kindOf(ReflectionKind.Enum)) return 'Enums'
		if (this.clientNames.has(reflection.name)) return 'Client'
		if (reflection.name.endsWith('Manager')) return 'Managers'
		if (reflection.kindOf(ReflectionKind.Interface) && /(JSON|Data)$/.test(reflection.name)) return 'Snapshots'
		if (reflection.kindOf(ReflectionKind.Interface)) return 'Options and types'
		return 'Structures'
	}

	/** The …Data types repeat their structure's fields: their pages are only reached through links, from the …JSON types and the structures. */
	inSidebar(reflection) {
		return !(reflection.kindOf(ReflectionKind.Interface) && reflection.name.endsWith('Data'))
	}

	/** PlaylistManager → playlist-manager, Options and types → options-and-types. */
	kebab(text) {
		return text
			.replace(/([a-z0-9])([A-Z])/g, '$1-$2')
			.replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
			.replace(/\s+/g, '-')
			.toLowerCase()
	}

	/**
	 * The front matter, with "Edit this page" pointing at the real source, and the note not to edit the page.
	 * Pages from outside this package (the gateway's enums) get no edit link: their source is generated too.
	 */
	frontMatter(fields, sourceFile, note) {
		const lines = Object.entries(fields).map(([key, value]) => `${key}: ${value}`)
		const isOwnSource = sourceFile?.startsWith(this.packageDir)
		lines.push(`custom_edit_url: ${isOwnSource ? this.editBaseUrl + relative(this.repoRoot, sourceFile) : 'null'}`)
		return `---\n${lines.join('\n')}\n---\n\n<!-- ${note} -->\n\n`
	}
}

await new DocsGenerator().run()
