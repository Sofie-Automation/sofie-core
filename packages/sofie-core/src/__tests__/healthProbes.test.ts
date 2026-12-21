import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest'
import Koa from 'koa'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { createHealthProbeRouter } from '../healthProbes.js'
import { IsJobWorkerStartedSpy } from '../__mocks__/worker.js'

const mockMongoCommand = vi.hoisted(() => vi.fn<(cmd: unknown, options: { signal: AbortSignal }) => Promise<unknown>>())
vi.mock('../collections/mongoConnection.js', () => ({
	getMongoDb: () => ({ command: mockMongoCommand }),
}))

describe('health probes', () => {
	let server: http.Server
	let baseUrl: string

	beforeAll(async () => {
		const app = new Koa()
		const router = createHealthProbeRouter()
		app.use(router.routes()).use(router.allowedMethods())

		server = http.createServer(app.callback())
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
		baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
	})
	afterAll(async () => {
		await new Promise((resolve) => server.close(resolve))
	})

	beforeEach(() => {
		IsJobWorkerStartedSpy.mockReset().mockReturnValue(true)
		mockMongoCommand.mockReset().mockResolvedValue({ ok: 1 })
	})

	async function get(path: string): Promise<{ status: number; body: string }> {
		const res = await fetch(baseUrl + path)
		return { status: res.status, body: await res.text() }
	}

	test('/healthz is OK, even when not ready', async () => {
		IsJobWorkerStartedSpy.mockReturnValue(false)
		mockMongoCommand.mockRejectedValue(new Error('connection refused'))

		expect(await get('/healthz')).toEqual({ status: 200, body: 'OK' })
	})

	test('/readyz is ready once the worker threads have started and mongo answers', async () => {
		expect(await get('/readyz')).toEqual({ status: 200, body: 'READY' })
		expect(mockMongoCommand).toHaveBeenCalledWith({ ping: 1 }, { signal: expect.any(AbortSignal) })
	})

	test('/readyz is not ready until the worker threads have started', async () => {
		IsJobWorkerStartedSpy.mockReturnValue(false)

		expect(await get('/readyz')).toEqual({ status: 503, body: 'Worker threads have not started' })
	})

	test('/readyz is not ready when mongo fails', async () => {
		mockMongoCommand.mockRejectedValue(new Error('connection refused'))

		const res = await get('/readyz')
		expect(res.status).toBe(503)
		expect(res.body).toMatch(/^MongoDB ping failed: .*connection refused/)
	})

	test('/readyz is not ready when mongo does not answer in time', async () => {
		IsJobWorkerStartedSpy.mockReturnValue(false)
		// Like the driver, only settle once aborted
		mockMongoCommand.mockImplementation(
			async (_command, { signal }) =>
				new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('Aborted'))))
		)

		expect(await get('/readyz')).toEqual({
			status: 503,
			body: 'Worker threads have not started, MongoDB did not answer within 2000ms',
		})
	})
})
