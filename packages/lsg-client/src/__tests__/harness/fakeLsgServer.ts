import type { IncomingHttpHeaders } from 'node:http'
import { WebSocketServer, type WebSocket } from 'ws'

/** A WebSocket server standing in for the LSG, for the connection spec: it records what clients send. */
export class FakeLsgServer {
	private readonly server = new WebSocketServer({ port: 0 })
	private readonly sockets = new Set<WebSocket>()
	/** Every message received, parsed, in order. */
	public readonly received: { event: string; reqid?: number; subscription?: { name: string } }[] = []
	/** The path of every connection, in order. */
	public readonly paths: (string | undefined)[] = []
	/** The request headers of every connection, in order. */
	public readonly headers: IncomingHttpHeaders[] = []
	private waiters: (() => void)[] = []

	constructor() {
		this.server.on('connection', (socket, request) => {
			this.paths.push(request.url)
			this.headers.push(request.headers)
			this.sockets.add(socket)
			socket.on('close', () => this.sockets.delete(socket))
			socket.on('message', (data: Buffer) => {
				this.received.push(JSON.parse(data.toString('utf8')))
				for (const waiter of this.waiters) waiter()
			})
		})
	}

	get port(): number {
		const address = this.server.address()
		return typeof address === 'object' && address ? address.port : 0
	}

	/** Resolves once a received message matches. */
	async waitFor(
		matches: (message: FakeLsgServer['received'][number]) => boolean
	): Promise<FakeLsgServer['received'][number]> {
		for (;;) {
			const found = this.received.find(matches)
			if (found) return found
			await new Promise<void>((resolve) => this.waiters.push(resolve))
			this.waiters = []
		}
	}

	/** Sends a message to every connected client. */
	send(message: object): void {
		for (const socket of this.sockets) socket.send(JSON.stringify(message))
	}

	/** Sends raw text, for messages that aren't JSON. */
	sendRaw(text: string): void {
		for (const socket of this.sockets) socket.send(text)
	}

	/** Drops every client connection, as a restarting LSG would. */
	dropClients(): void {
		for (const socket of this.sockets) socket.terminate()
	}

	async close(): Promise<void> {
		this.dropClients()
		await new Promise((resolve) => this.server.close(resolve))
	}
}
