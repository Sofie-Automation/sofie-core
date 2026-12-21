import { describe, it, expect, beforeEach, afterEach, vi, type MockInstance } from 'vitest'
import { FetchError, ResponseError } from '@sofie-automation/openapi'
import { RestHandler } from '#client-sdk/handlers/restHandler.js'
import { SofieActionError } from '#client-sdk/handlers/rest/sofieActionError.js'

describe('RestHandler', () => {
	let fetchMock: MockInstance

	beforeEach(() => {
		fetchMock = vi
			.spyOn(globalThis, 'fetch')
			.mockImplementation(async () => new Response(JSON.stringify({ status: 200 }), { status: 200 }))
	})
	afterEach(() => fetchMock.mockRestore())

	/** The URL, method and JSON body of the last request. */
	const lastRequest = () => {
		const [url, init] = fetchMock.mock.lastCall as [string, RequestInit]
		return { url, method: init.method, body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined }
	}

	// Every action, with the request Sofie's REST API expects for it.
	it.each<[string, (rest: RestHandler) => Promise<unknown>, object | undefined]>([
		['PUT /playlists/p/activate', async (r) => r.playlists.activate('p', true), { rehearsal: true }],
		[
			'PUT /playlists/p/rundowns/r/activate-adlib-testing',
			async (r) => r.playlists.activateAdLibTesting('p', 'r'),
			undefined,
		],
		['PUT /playlists/p/deactivate', async (r) => r.playlists.deactivate('p'), undefined],
		['PUT /playlists/p/set-next-part', async (r) => r.playlists.setNextPart('p', 'pt'), { partId: 'pt' }],
		['POST /playlists/p/set-next-segment', async (r) => r.playlists.setNextSegment('p', 's'), { segmentId: 's' }],
		[
			'POST /playlists/p/queue-next-segment',
			async (r) => r.playlists.queueNextSegment('p', 's'),
			{ segmentId: 's' },
		],
		[
			'POST /playlists/p/execute-adlib',
			async (r) => r.playlists.executeAdLib('p', 'a', 'variant', { o: 1 }),
			{ adLibId: 'a', actionType: 'variant', adLibOptions: { o: 1 } },
		],
		[
			'POST /playlists/p/execute-bucket-adlib',
			async (r) => r.playlists.executeBucketAdLib('p', 'b', 'x', 'variant'),
			{ bucketId: 'b', externalId: 'x', actionType: 'variant' },
		],
		['POST /playlists/p/move-next-part', async (r) => r.playlists.moveNextPart('p', -1), { delta: -1 }],
		[
			'POST /playlists/p/move-next-segment',
			async (r) => r.playlists.moveNextSegment('p', 2, true),
			{ delta: 2, ignoreQuickLoop: true },
		],
		['PUT /playlists/p/reset-playlist', async (r) => r.playlists.reset('p'), undefined],
		['PUT /playlists/p/reload-playlist', async (r) => r.playlists.reload('p'), undefined],
		[
			'PUT /playlists/p/clear-sourcelayers',
			async (r) => r.playlists.clearSourceLayers('p', ['l']),
			{ sourceLayerIds: ['l'] },
		],
		['POST /playlists/p/take', async (r) => r.playlists.take('p', 'i'), { fromPartInstanceId: 'i' }],
		[
			'PUT /studios/s/switch-route-set',
			async (r) => r.studios.switchRouteSet('s', 'rs', true),
			{ routeSetId: 'rs', active: true },
		],
		['POST /studios/s/baseline/reload', async (r) => r.studios.reloadBaseline('s'), undefined],
		['POST /studios/s/action', async (r) => r.studios.upgradeBlueprint('s'), { action: 'blueprintUpgrade' }],
	])('sends %s', async (request, action, body) => {
		await action(new RestHandler({ url: 'http://sofie:3000/api/v1.0' }))

		const [method, path] = request.split(' ')
		expect(lastRequest()).toEqual({ url: `http://sofie:3000/api/v1.0${path}`, method, body })
	})

	it('sends requests under the given URL, path included', async () => {
		await new RestHandler({ url: 'https://example.com/sofie/api/v1.0' }).playlists.deactivate('playlist0')

		expect(lastRequest()).toEqual({
			url: 'https://example.com/sofie/api/v1.0/playlists/playlist0/deactivate',
			method: 'PUT',
			body: undefined,
		})
	})

	it('takes a URL object, with a trailing slash', async () => {
		await new RestHandler({ url: new URL('https://example.com/sofie/api/v1.0/') }).playlists.reset('playlist0')

		expect(lastRequest().url).toBe('https://example.com/sofie/api/v1.0/playlists/playlist0/reset-playlist')
	})

	it('defaults to Sofie on localhost', async () => {
		await new RestHandler().playlists.reset('playlist0')

		expect(lastRequest().url).toBe('http://localhost:3000/api/v1.0/playlists/playlist0/reset-playlist')
	})

	it('makes requests through the given fetch', async () => {
		const ownFetch = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ status: 200 }), { status: 200 }))

		await new RestHandler({ url: 'http://sofie:3000/api/v1.0', fetch: ownFetch }).playlists.reset('playlist0')

		expect(ownFetch).toHaveBeenCalledWith(
			'http://sofie:3000/api/v1.0/playlists/playlist0/reset-playlist',
			expect.objectContaining({ method: 'PUT' })
		)
		expect(fetchMock).not.toHaveBeenCalled()
	})

	it("fails with Sofie's message when it refuses an action", async () => {
		fetchMock.mockImplementation(
			async () =>
				new Response(JSON.stringify({ status: 412, message: 'Playlist is not active' }), {
					status: 412,
					statusText: 'Precondition Failed',
				})
		)

		const error = await new RestHandler({ url: 'http://sofie:3000/api/v1.0' }).playlists
			.take('playlist0')
			.catch((e: unknown) => e)

		expect(error).toBeInstanceOf(SofieActionError)
		expect(error).toMatchObject({ message: 'Playlist is not active', status: 412 })
	})

	it("fails when Sofie can't be reached", async () => {
		fetchMock.mockRejectedValue(new TypeError('fetch failed'))

		await expect(
			new RestHandler({ url: 'http://sofie:3000/api/v1.0' }).playlists.take('playlist0')
		).rejects.toThrow(new SofieActionError("Sofie couldn't be reached: fetch failed"))
	})
})

describe('SofieActionError.from', () => {
	it('falls back to the status text when the body has no message', async () => {
		const response = new Response('not json', { status: 500, statusText: 'Internal Server Error' })

		const error = await SofieActionError.from(new ResponseError(response))

		expect(error).toMatchObject({ message: 'Internal Server Error', status: 500 })
	})

	it('names the status when there is no status text either', async () => {
		const error = await SofieActionError.from(new ResponseError(new Response(null, { status: 404 })))

		expect(error.message).toBe('Request failed with status 404')
	})

	it('keeps a SofieActionError, and wraps anything else', async () => {
		const original = new SofieActionError('As is')

		await expect(SofieActionError.from(original)).resolves.toBe(original)
		await expect(SofieActionError.from(new Error('plain'))).resolves.toMatchObject({ message: 'plain' })
		await expect(SofieActionError.from('text')).resolves.toMatchObject({ message: 'text' })
		await expect(SofieActionError.from(new FetchError(new Error('down')))).resolves.toMatchObject({
			message: "Sofie couldn't be reached: down",
		})
	})
})
