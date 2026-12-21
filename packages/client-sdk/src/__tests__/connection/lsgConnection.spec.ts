import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { WebSocket as WsWebSocket } from 'ws'
import { LiveStatusGatewayClient } from '#client-sdk/connection/lsgConnection.js'
import { FakeLsgServer } from '../harness/fakeLsgServer.js'

describe('LiveStatusGatewayClient', () => {
	let server: FakeLsgServer
	let connection: LiveStatusGatewayClient

	beforeEach(() => {
		server = new FakeLsgServer()
		connection = new LiveStatusGatewayClient({ url: `ws://127.0.0.1:${server.port}`, reconnectDelayMs: 50 })
	})
	afterEach(async () => {
		connection.disconnect()
		await server.close()
	})

	it('subscribes to the topics listened to before connecting, then pings', async () => {
		connection.on('studio', () => undefined)

		await connection.connect()
		await server.waitFor((message) => message.event === 'ping')

		expect(server.received.map((message) => [message.event, message.subscription?.name])).toEqual([
			['subscribe', 'studio'],
			['ping', undefined],
		])
	})

	it('emits synced on the pong to its ping, after the topics before it', async () => {
		const events: string[] = []
		connection.on('studio', () => events.push('studio'))
		connection.on('synced', () => events.push('synced'))
		await connection.connect()
		const ping = await server.waitFor((message) => message.event === 'ping')

		server.send({ event: 'pong', reqid: (ping.reqid ?? 0) + 100 })
		server.send({ event: 'studio', id: 'studio0', name: 'Studio', playlists: [] })
		server.send({ event: 'pong', reqid: ping.reqid })
		await new Promise<void>((resolve) => connection.on('synced', resolve))

		expect(events).toEqual(['studio', 'synced'])
	})

	it('subscribes and unsubscribes as topics get their first and lose their last listener', async () => {
		await connection.connect()

		const stop = connection.on('buckets', () => undefined)
		await server.waitFor((message) => message.event === 'subscribe')
		stop()
		const unsubscribe = await server.waitFor((message) => message.event === 'unsubscribe')

		expect(unsubscribe.subscription?.name).toBe('buckets')
	})

	it('warns about unknown events and reports messages it cannot parse', async () => {
		const warn = vi.fn()
		connection.on('warn', warn)
		await connection.connect()
		const error = new Promise<Error>((resolve) => connection.on('error', resolve))

		server.send({ event: 'mystery' })
		server.sendRaw('{ not json')

		await expect(error).resolves.toBeInstanceOf(Error)
		expect(warn).toHaveBeenCalledWith('Received unknown event "mystery"')
	})

	it('reconnects after the connection drops, and subscribes again', async () => {
		connection.on('studio', () => undefined)
		const disconnected = vi.fn()
		connection.on('disconnected', disconnected)
		await connection.connect()
		await server.waitFor((message) => message.event === 'ping')

		const reconnected = new Promise<void>((resolve) => connection.on('connected', resolve))
		server.dropClients()
		await reconnected
		await server.waitFor(
			(message) => message.event === 'ping' && server.received.filter((m) => m.event === 'ping').length === 2
		)

		expect(disconnected).toHaveBeenCalledTimes(1)
		expect(server.received.filter((message) => message.event === 'subscribe')).toHaveLength(2)
	})

	it('stays disconnected after disconnect', async () => {
		const connected = vi.fn()
		await connection.connect()
		connection.on('connected', connected)

		connection.disconnect()
		await new Promise((resolve) => setTimeout(resolve, 100))

		expect(connected).not.toHaveBeenCalled()
		expect(connection.isConnected).toBe(false)
	})

	it.each<[string, (port: number) => string | URL]>([
		['a ws URL with a path', (port) => `ws://127.0.0.1:${port}/sofie/lsg`],
		['an http URL', (port) => `http://127.0.0.1:${port}/sofie/lsg`],
		['a URL object', (port) => new URL(`ws://127.0.0.1:${port}/sofie/lsg`)],
	])('connects to %s', async (_name, url) => {
		connection.disconnect()
		connection = new LiveStatusGatewayClient({ url: url(server.port) })

		await connection.connect()

		expect(server.paths).toEqual(['/sofie/lsg'])
	})

	it('opens the connection with the given WebSocket class, on every connect', async () => {
		const opened: string[] = []
		class AuthedWebSocket extends WsWebSocket {
			constructor(url: string) {
				super(url, { headers: { authorization: 'Bearer token' } })
				opened.push(url)
			}
		}
		connection.disconnect()
		connection = new LiveStatusGatewayClient({
			url: `ws://127.0.0.1:${server.port}`,
			WebSocket: AuthedWebSocket,
			reconnectDelayMs: 50,
		})
		connection.on('studio', () => undefined)

		await connection.connect()
		await server.waitFor((message) => message.event === 'ping')
		const reconnected = new Promise<void>((resolve) => connection.on('connected', resolve))
		server.dropClients()
		await reconnected

		expect(opened).toEqual([`ws://127.0.0.1:${server.port}/`, `ws://127.0.0.1:${server.port}/`])
		expect(server.headers.map((headers) => headers.authorization)).toEqual(['Bearer token', 'Bearer token'])
	})

	it('rejects a second connect while connected', async () => {
		await connection.connect()

		await expect(connection.connect()).rejects.toThrow('Already Connected')
	})
})
