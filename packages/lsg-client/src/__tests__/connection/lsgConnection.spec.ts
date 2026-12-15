import { LiveStatusGatewayClient } from '#lsg-client/connection/lsgConnection.js'
import { FakeLsgServer } from '../harness/fakeLsgServer.js'

describe('LiveStatusGatewayClient', () => {
	let server: FakeLsgServer
	let connection: LiveStatusGatewayClient

	beforeEach(() => {
		server = new FakeLsgServer()
		connection = new LiveStatusGatewayClient({ host: '127.0.0.1', port: server.port, reconnectDelayMs: 50 })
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
		const warn = jest.fn()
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
		const disconnected = jest.fn()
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
		const connected = jest.fn()
		await connection.connect()
		connection.on('connected', connected)

		connection.disconnect()
		await new Promise((resolve) => setTimeout(resolve, 100))

		expect(connected).not.toHaveBeenCalled()
		expect(connection.isConnected).toBe(false)
	})

	it('rejects a second connect while connected', async () => {
		await connection.connect()

		await expect(connection.connect()).rejects.toThrow('Already Connected')
	})
})
