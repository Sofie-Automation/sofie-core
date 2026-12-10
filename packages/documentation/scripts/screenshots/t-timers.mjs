#!/usr/bin/env node
/**
 * Regenerates the T-timer screenshots used in the blueprint developer docs,
 * and the highlight boxes that mark the T-timer in each of them.
 *
 * No Sofie needs to be running.
 * The script starts the webui dev server and feeds the UI the data in t-timers.fixture.json, in place of a Sofie server.
 * The browser clock is stopped at the fixture's `recordedAt`, in the fixture's `timezone`, so every run gives the same screenshots.
 * Moving `recordedAt` moves every value on screen, as if the screenshots were taken at that moment.
 * To change what the screenshots show, edit the fixture, for example the `tTimers` of the playlist in `rundownPlaylists`.
 *
 * Usage:
 *   node scripts/screenshots/t-timers.mjs [--url <webui>] [--chrome <path>] [--only <name>,<name>]
 *     Takes the screenshots, or only the named ones (see getShots()).
 *     The highlights of the other screenshots are kept.
 *     Starts its own webui dev server, unless --url points at one that is already running.
 *
 *   node scripts/screenshots/t-timers.mjs --record [--url http://localhost:3005] [--chrome <path>]
 *     Records a new fixture from a running Sofie.
 *     A playlist has to be active in the studio, with a part on air and the T-timers set.
 *     The fixture captures that moment.
 *
 * Talks to Chrome over the DevTools protocol directly, so it needs no dependencies beyond the repo, Node and an installed Chrome.
 */

import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const DOCS_ROOT = path.resolve(SCRIPT_DIR, '../..')
const REPO_ROOT = path.resolve(DOCS_ROOT, '../..')
const WEBUI_DIR = path.join(REPO_ROOT, 'packages/webui')
const FIXTURE_FILE = path.join(SCRIPT_DIR, 't-timers.fixture.json')
const IMAGE_DIR = path.join(DOCS_ROOT, 'static/img/docs/for-developers/t-timers')
const HIGHLIGHTS_FILE = path.join(DOCS_ROOT, 'docs/for-developers/for-blueprint-developers/t-timers/_screenshots.json')

// Extra space around the highlighted element, in CSS pixels
const HIGHLIGHT_PADDING = 4

// Collections the screenshots don't depend on, left out of the fixture to keep it small
const EXCLUDED_COLLECTIONS = ['peripheralDevices', 'uiPieceContentStatuses']

// The requests the webui sends to the Sofie server over HTTP, which are recorded and replayed
const SERVER_PATHS = ['/meteor-runtime-config.js', '/api/*', '/site.webmanifest', '/images/sofie-logo.svg']

const { values: args } = parseArgs({
	options: {
		record: { type: 'boolean', default: false },
		// Comma-separated shot names, to take only some of the screenshots
		only: { type: 'string' },
		url: { type: 'string' },
		chrome: { type: 'string', default: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' },
	},
})

/**
 * Each shot is a page, the area to capture and the element to highlight.
 * `capture: null` captures the whole viewport.
 * `capturePadding` adds space around the captured element, in CSS pixels, as a number or as `{ x, y }`.
 */
function getShots(studioId) {
	const fullScreen = { width: 1904, height: 1039, scale: 1 }
	return [
		{
			name: 'rundownHeader',
			file: 'rundown-header.png',
			url: `/activeRundown/${studioId}`,
			viewport: { width: 1483, height: 900, scale: 2 },
			capture: '.rundown-header',
			highlight: '.rundown-header__clocks-timers',
		},
		{
			name: 'overChip',
			file: 'over-chip.png',
			url: `/activeRundown/${studioId}`,
			viewport: { width: 1483, height: 900, scale: 2 },
			capture: '.rundown-header__clocks-timers__row:nth-child(1)',
			// The timer rows sit close together, so only pad the sides
			capturePadding: { x: 8, y: 0 },
			highlight: '.rundown-header__clocks-timers__row:nth-child(1) .over-under-chip',
		},
		{
			name: 'underChip',
			file: 'under-chip.png',
			url: `/activeRundown/${studioId}`,
			viewport: { width: 1483, height: 900, scale: 2 },
			capture: '.rundown-header__clocks-timers__row:nth-child(2)',
			// The timer rows sit close together, so only pad the sides
			capturePadding: { x: 8, y: 0 },
			highlight: '.rundown-header__clocks-timers__row:nth-child(2) .over-under-chip',
		},
		{
			name: 'presenterScreen',
			file: 'presenter-screen.png',
			url: `/countdowns/${studioId}/presenter`,
			viewport: fullScreen,
			capture: null,
			highlight: '.rundown-status-bar__t-timer',
		},
		{
			name: 'directorScreen',
			file: 'director-screen.png',
			url: `/countdowns/${studioId}/director`,
			viewport: fullScreen,
			capture: null,
			highlight: '.rundown-status-bar__t-timer',
		},
		{
			name: 'prompterScreen',
			file: 'prompter-screen.png',
			url: `/prompter/${studioId}`,
			viewport: fullScreen,
			capture: null,
			highlight: '.rundown-status-bar__t-timer',
		},
	]
}

async function main() {
	const userDataDir = await mkdtemp(path.join(tmpdir(), 'sofie-docs-screenshots-'))
	const cleanup = []
	try {
		const chrome = await launchChrome(args.chrome, userDataDir)
		cleanup.push(() => chrome.close())
		const page = await chrome.newPage()

		if (args.record) {
			await record(page, args.url ?? 'http://localhost:3005')
		} else {
			let webuiUrl = args.url
			if (!webuiUrl) {
				const webui = await startWebui()
				cleanup.push(() => webui.stop())
				webuiUrl = webui.url
			}
			await takeScreenshots(page, webuiUrl)
		}
	} finally {
		for (const fn of cleanup.reverse()) await fn()
		await rm(userDataDir, { recursive: true, force: true, maxRetries: 5 })
	}
}

// Recording

/** Records what the Sofie server sends the UI on each page into a fixture */
async function record(page, webuiUrl) {
	const studioId = await getFirstStudioId(webuiUrl)
	console.log(`Recording from ${webuiUrl}, studio ${studioId}`)

	const fixture = { recordedAt: null, timezone: null, studioId, http: {}, collections: {}, methods: {} }
	let recordedTimers = null

	await page.addScript(RECORDING_SCRIPT)
	await page.interceptRequests(getServerRequestPatterns(webuiUrl), 'Response', async (event) => {
		const url = new URL(event.request.url)
		const { body, base64Encoded } = await page.send('Fetch.getResponseBody', { requestId: event.requestId })
		const contentType = event.responseHeaders?.find((h) => h.name.toLowerCase() === 'content-type')?.value
		fixture.http[url.pathname + url.search] = {
			status: event.responseStatusCode,
			contentType,
			body: base64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body,
		}
		await page.send('Fetch.continueRequest', { requestId: event.requestId })
	})

	for (const shot of getShots(studioId)) {
		await openShotPage(page, webuiUrl, shot)
		// Freeze the screenshots at the moment the first page was ready
		fixture.recordedAt ??= Date.now()
		// Clock times are shown in the browser's timezone, so replay in the same one
		fixture.timezone ??= await page.evaluate('Intl.DateTimeFormat().resolvedOptions().timeZone')
		addToFixture(fixture, JSON.parse(await page.evaluate('JSON.stringify(window.__ddpRecording)')))

		// The timers have to be in the state they were in at recordedAt, so a change while recording spoils the fixture
		const timers = getTimers(fixture)
		recordedTimers ??= timers
		if (timers !== recordedTimers) {
			throw new Error(`The T-timers changed while recording ${shot.url}. Record again while nothing changes them.`)
		}
		console.log(`Recorded ${shot.url}`)
	}

	await writeFile(FIXTURE_FILE, JSON.stringify(fixture, null, '\t') + '\n')
	console.log(`Saved ${path.relative(DOCS_ROOT, FIXTURE_FILE)}`)
}

/** Records the DDP messages of the webui's connection to the Sofie server */
const RECORDING_SCRIPT = `(() => {
	window.__ddpRecording = { received: [], sent: [] }
	const RealWebSocket = window.WebSocket
	window.WebSocket = class extends RealWebSocket {
		constructor(url, protocols) {
			super(url, protocols)
			if (!String(url).endsWith('/websocket')) return
			this.addEventListener('message', (event) => window.__ddpRecording.received.push(event.data))
			const send = this.send.bind(this)
			this.send = (data) => {
				window.__ddpRecording.sent.push(data)
				send(data)
			}
		}
	}
})()`

/** Applies the recorded DDP messages to the fixture's documents and method results */
function addToFixture(fixture, recording) {
	const methodNames = new Map()
	for (const raw of recording.sent) {
		const message = JSON.parse(raw)
		if (message.msg === 'method') methodNames.set(message.id, message.method)
	}

	for (const raw of recording.received) {
		const message = JSON.parse(raw)
		switch (message.msg) {
			case 'added':
			case 'changed': {
				if (EXCLUDED_COLLECTIONS.includes(message.collection)) break
				const collection = (fixture.collections[message.collection] ??= {})
				const doc = (collection[message.id] ??= {})
				Object.assign(doc, message.fields)
				for (const field of message.cleared ?? []) delete doc[field]
				break
			}
			case 'removed':
				delete fixture.collections[message.collection]?.[message.id]
				break
			case 'result':
				if (methodNames.has(message.id) && !message.error) {
					fixture.methods[methodNames.get(message.id)] = message.result ?? null
				}
				break
		}
	}
}

/** The T-timers of the recorded playlists, as a string for comparing */
function getTimers(fixture) {
	return JSON.stringify(Object.values(fixture.collections.rundownPlaylists ?? {}).map((playlist) => playlist.tTimers))
}

/** URL patterns matching the requests to the Sofie server, and not the webui's own files */
function getServerRequestPatterns(webuiUrl) {
	const origin = new URL(webuiUrl).origin
	return SERVER_PATHS.map((serverPath) => origin + serverPath)
}

async function getFirstStudioId(webuiUrl) {
	const response = await fetch(`${webuiUrl}/api/v1.0/studios`)
	if (!response.ok) throw new Error(`Couldn't list studios: HTTP ${response.status}`)
	const { result } = await response.json()
	if (!result?.length) throw new Error('Sofie has no studios')
	return result[0].id
}

// Taking screenshots

async function takeScreenshots(page, webuiUrl) {
	const fixture = JSON.parse(await readFile(FIXTURE_FILE, 'utf8'))
	console.log(`Using ${webuiUrl}, with the data recorded at ${new Date(fixture.recordedAt).toISOString()}`)

	await page.addScript(getReplayScript(fixture))
	if (fixture.timezone) await page.send('Emulation.setTimezoneOverride', { timezoneId: fixture.timezone })
	await page.interceptRequests(getServerRequestPatterns(webuiUrl), 'Request', async (event) => {
		const url = new URL(event.request.url)
		const response = fixture.http[url.pathname + url.search] ?? { status: 404, contentType: 'text/plain', body: '' }
		await page.send('Fetch.fulfillRequest', {
			requestId: event.requestId,
			responseCode: response.status,
			responseHeaders: response.contentType ? [{ name: 'Content-Type', value: response.contentType }] : [],
			body: Buffer.from(response.body).toString('base64'),
		})
	})

	const only = args.only?.split(',').map((name) => name.trim())
	const shots = getShots(fixture.studioId).filter((shot) => !only || only.includes(shot.name))
	if (only && shots.length !== only.length) throw new Error(`Unknown shot name in --only ${args.only}`)

	const highlights = only ? JSON.parse(await readFile(HIGHLIGHTS_FILE, 'utf8')) : {}
	for (const shot of shots) {
		await openShotPage(page, webuiUrl, shot)
		highlights[shot.name] = await capture(page, shot)
		console.log(`Saved ${shot.file}`)
	}

	await writeFile(HIGHLIGHTS_FILE, JSON.stringify(highlights, null, '\t') + '\n')
	console.log(`Saved ${path.relative(DOCS_ROOT, HIGHLIGHTS_FILE)}`)
}

/**
 * Stands in for the Sofie server: freezes the clock at the recording time,
 * and answers the webui's DDP connection from the fixture.
 */
function getReplayScript(fixture) {
	return `(() => {
	const fixture = ${JSON.stringify(fixture)}
	const now = fixture.recordedAt

	// The UI only updates its timing when the clock moves, so the clock runs until the page is ready.
	// Setting window.__stopClock then stops it at the recording time.
	const RealDate = Date
	const pageLoaded = RealDate.now()
	const clock = () => (window.__stopClock ? now : now - 10000 + (RealDate.now() - pageLoaded))
	window.Date = class extends RealDate {
		constructor(...args) {
			if (args.length === 0) super(clock())
			else super(...args)
		}
		static now() {
			return clock()
		}
	}

	class FakeSofieConnection {
		readyState = 0
		constructor(url) {
			this.url = url
			setTimeout(() => {
				this.readyState = 1
				this.onopen?.({})
			})
		}
		reply(message) {
			setTimeout(() => this.onmessage?.({ data: JSON.stringify(message) }))
		}
		send(raw) {
			const message = JSON.parse(raw)
			switch (message.msg) {
				case 'connect':
					this.reply({ msg: 'connected', session: 'docs-screenshots' })
					// Send all documents up front, so that every subscription is complete when it becomes ready
					for (const [collection, docs] of Object.entries(fixture.collections)) {
						for (const [id, fields] of Object.entries(docs)) this.reply({ msg: 'added', collection, id, fields })
					}
					break
				case 'ping':
					this.reply({ msg: 'pong', id: message.id })
					break
				case 'sub':
					this.reply({ msg: 'ready', subs: [message.id] })
					break
				case 'unsub':
					this.reply({ msg: 'nosub', id: message.id })
					break
				case 'method': {
					let result = fixture.methods[message.method] ?? null
					// The UI syncs its clock with the server's, so the server's time has to match the page's clock
					if (result && typeof result === 'object' && 'currentTime' in result) result = { ...result, currentTime: clock() }
					this.reply({ msg: 'result', id: message.id, result })
					this.reply({ msg: 'updated', methods: [message.id] })
					break
				}
			}
		}
		close() {
			this.readyState = 3
		}
		addEventListener() {}
		removeEventListener() {}
	}

	// Only the connection to the Sofie server is replaced, not the dev server's own connection
	const RealWebSocket = window.WebSocket
	window.WebSocket = function (url, protocols) {
		if (String(url).endsWith('/websocket')) return new FakeSofieConnection(url)
		return new RealWebSocket(url, protocols)
	}
	Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 })
})()`
}

/** Starts the webui dev server on a free port, not connected to any Sofie server */
async function startWebui() {
	const port = await getFreePort()
	const url = `http://127.0.0.1:${port}`
	console.log(`Starting the webui dev server on ${url}`)

	const proc = spawn(path.join(REPO_ROOT, 'node_modules/.bin/vite'), [], {
		cwd: WEBUI_DIR,
		env: { ...process.env, SOFIE_VITE_PORT: String(port), SOFIE_PORT: String(await getFreePort()) },
		stdio: ['ignore', 'pipe', 'pipe'],
	})
	let output = ''
	proc.stdout.on('data', (chunk) => (output += chunk))
	proc.stderr.on('data', (chunk) => (output += chunk))

	const stop = async () => {
		if (proc.exitCode !== null) return
		const exited = new Promise((resolve) => proc.once('exit', resolve))
		proc.kill()
		await exited
	}

	const deadline = Date.now() + 120000
	while (Date.now() < deadline) {
		if (proc.exitCode !== null) throw new Error(`The webui dev server exited:\n${output}`)
		try {
			if ((await fetch(url)).ok) return { url, stop }
		} catch {
			// Not listening yet
		}
		await sleep(500)
	}
	await stop()
	throw new Error(`The webui dev server didn't start:\n${output}`)
}

function getFreePort() {
	return new Promise((resolve, reject) => {
		const server = createServer()
		server.listen(0, '127.0.0.1', () => {
			const { port } = server.address()
			server.close(() => resolve(port))
		})
		server.on('error', reject)
	})
}

// Pages

async function openShotPage(page, webuiUrl, shot) {
	const { width, height, scale } = shot.viewport
	await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false })
	await page.send('Page.navigate', { url: webuiUrl + shot.url })

	// The timer only renders once the playlist data has arrived, and its text fills in a moment later
	await page.waitFor(`document.querySelector(${JSON.stringify(shot.highlight)})?.innerText.trim()`, shot.highlight)
	// When replaying, stop the clock at the recording time, and give the UI a moment to show it
	await page.evaluate('window.__stopClock = true')
	await sleep(1500)
}

/** Saves the screenshot, and returns where the highlighted element is in it */
async function capture(page, shot) {
	const { width, height } = shot.viewport
	const area = shot.capture
		? padRect(await page.getRect(shot.capture), shot.capturePadding ?? 0)
		: { x: 0, y: 0, width, height }
	const target = await page.getRect(shot.highlight)

	const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { ...area, scale: 1 } })
	await writeFile(path.join(IMAGE_DIR, shot.file), Buffer.from(data, 'base64'))

	return toPercentOf(area, target)
}

function padRect(rect, padding) {
	const { x, y } = typeof padding === 'number' ? { x: padding, y: padding } : padding
	return { x: rect.x - x, y: rect.y - y, width: rect.width + 2 * x, height: rect.height + 2 * y }
}

/** The target's position within the captured area, padded, in percent of the captured area */
function toPercentOf(area, target) {
	const left = Math.max(target.x - HIGHLIGHT_PADDING, area.x)
	const top = Math.max(target.y - HIGHLIGHT_PADDING, area.y)
	const right = Math.min(target.x + target.width + HIGHLIGHT_PADDING, area.x + area.width)
	const bottom = Math.min(target.y + target.height + HIGHLIGHT_PADDING, area.y + area.height)
	const percent = (value, total) => Math.round((value / total) * 10000) / 100
	return {
		left: percent(left - area.x, area.width),
		top: percent(top - area.y, area.height),
		width: percent(right - left, area.width),
		height: percent(bottom - top, area.height),
	}
}

// Chrome

async function launchChrome(executable, userDataDir) {
	const proc = spawn(executable, [
		'--headless=new',
		'--disable-gpu',
		'--hide-scrollbars',
		'--remote-debugging-port=0',
		`--user-data-dir=${userDataDir}`,
		'about:blank',
	])
	const wsUrl = await new Promise((resolve, reject) => {
		let output = ''
		proc.stderr.on('data', (chunk) => {
			output += chunk
			const match = output.match(/DevTools listening on (ws:\/\/\S+)/)
			if (match) resolve(match[1])
		})
		proc.on('error', reject)
		proc.on('exit', (code) => reject(new Error(`Chrome exited with code ${code}:\n${output}`)))
	})

	const connection = await CdpConnection.connect(wsUrl)
	return {
		async newPage() {
			const { targetId } = await connection.send('Target.createTarget', { url: 'about:blank' })
			const { sessionId } = await connection.send('Target.attachToTarget', { targetId, flatten: true })
			return new Page(connection, sessionId)
		},
		async close() {
			connection.close()
			if (proc.exitCode !== null) return
			const exited = new Promise((resolve) => proc.once('exit', resolve))
			proc.kill()
			await exited
		},
	}
}

/** A minimal Chrome DevTools protocol client */
class CdpConnection {
	#ws
	#nextId = 1
	#pending = new Map()
	#listeners = new Map()

	static async connect(url) {
		const ws = new WebSocket(url)
		await new Promise((resolve, reject) => {
			ws.addEventListener('open', resolve, { once: true })
			ws.addEventListener('error', reject, { once: true })
		})
		return new CdpConnection(ws)
	}

	constructor(ws) {
		this.#ws = ws
		// Settle every command still waiting when the connection goes, so that nothing waits forever
		const rejectPending = () => {
			for (const pending of this.#pending.values()) pending.reject(new Error(`${pending.method}: Chrome disconnected`))
			this.#pending.clear()
		}
		ws.addEventListener('close', rejectPending)
		ws.addEventListener('error', rejectPending)
		ws.addEventListener('message', (event) => {
			const message = JSON.parse(event.data)
			if (message.id === undefined) {
				this.#listeners.get(`${message.sessionId}:${message.method}`)?.(message.params)
				return
			}
			const pending = this.#pending.get(message.id)
			if (!pending) return
			this.#pending.delete(message.id)
			if (message.error) pending.reject(new Error(`${pending.method}: ${message.error.message}`))
			else pending.resolve(message.result)
		})
	}

	send(method, params = {}, sessionId = undefined) {
		if (this.#ws.readyState !== WebSocket.OPEN) return Promise.reject(new Error(`${method}: Chrome disconnected`))
		const id = this.#nextId++
		const result = new Promise((resolve, reject) => this.#pending.set(id, { method, resolve, reject }))
		this.#ws.send(JSON.stringify({ id, method, params, sessionId }))
		return result
	}

	on(sessionId, method, listener) {
		this.#listeners.set(`${sessionId}:${method}`, listener)
	}

	close() {
		this.#ws.close()
	}
}

class Page {
	constructor(connection, sessionId) {
		this.connection = connection
		this.sessionId = sessionId
	}

	send(method, params) {
		return this.connection.send(method, params, this.sessionId)
	}

	/** Runs the script in every page before the page's own scripts */
	async addScript(source) {
		await this.send('Page.enable')
		await this.send('Page.addScriptToEvaluateOnNewDocument', { source })
	}

	/** Pauses matching requests at the given stage and hands them to the handler, which must continue or fulfil them */
	async interceptRequests(urlPatterns, requestStage, handler) {
		this.connection.on(this.sessionId, 'Fetch.requestPaused', (event) =>
			handler(event).catch((error) => console.error(`${event.request.url}: ${error.message}`))
		)
		await this.send('Fetch.enable', { patterns: urlPatterns.map((urlPattern) => ({ urlPattern, requestStage })) })
	}

	async evaluate(expression) {
		const { result, exceptionDetails } = await this.send('Runtime.evaluate', { expression, returnByValue: true })
		if (exceptionDetails) throw new Error(`${expression}: ${exceptionDetails.exception?.description}`)
		return result.value
	}

	async waitFor(expression, description, timeoutMs = 60000) {
		const deadline = Date.now() + timeoutMs
		while (Date.now() < deadline) {
			if (await this.evaluate(`Boolean(${expression})`)) return
			await sleep(250)
		}
		throw new Error(`Timed out waiting for ${description}`)
	}

	/** The element's box, or for an element without a box of its own (display: contents) the box around its descendants */
	async getRect(selector) {
		const rect = await this.evaluate(`(() => {
			const element = document.querySelector(${JSON.stringify(selector)})
			if (!element) return null
			const rects = [element, ...element.querySelectorAll('*')]
				.map((e) => e.getBoundingClientRect())
				.filter((r) => r.width > 0 && r.height > 0)
			if (!rects.length) return null
			const left = Math.min(...rects.map((r) => r.left))
			const top = Math.min(...rects.map((r) => r.top))
			const right = Math.max(...rects.map((r) => r.right))
			const bottom = Math.max(...rects.map((r) => r.bottom))
			return { x: left, y: top, width: right - left, height: bottom - top }
		})()`)
		if (!rect) throw new Error(`No element matches ${selector}`)
		return rect
	}
}

function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms))
}

main().catch((error) => {
	console.error(error.message)
	process.exitCode = 1
})
