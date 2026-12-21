import { vi } from 'vitest'
import { EventSource } from '#client-sdk/contracts/eventSource.js'
import type { LiveStatusClientHandlers } from '#client-sdk/connection/lsgConnection.js'

/**
 * Stands in for the LSG connection: specs push messages in, and see which topics are listened to.
 * Replace the real one in a spec with:
 * vi.mock('#client-sdk/connection/lsgConnection.js', async () => vi.importActual('./harness/fakeConnection'))
 */
export class LiveStatusGatewayClient extends EventSource<LiveStatusClientHandlers> {
	/** The LSG topics with listeners, as the real connection would be subscribed to them. */
	public readonly listened = new Set<string>()
	private static readonly LIFECYCLE = new Set(['connected', 'synced', 'disconnected', 'debug', 'warn', 'error'])
	public connect = vi.fn(async () => undefined)
	public disconnect = vi.fn()

	/** Delivers one message, or one lifecycle event, as if it came from the LSG. */
	deliver<K extends keyof LiveStatusClientHandlers & string>(topic: K, ...args: LiveStatusClientHandlers[K]): void {
		this.emit(topic, ...args)
	}

	protected override onFirstListener(topic: string): void {
		if (!LiveStatusGatewayClient.LIFECYCLE.has(topic)) this.listened.add(topic)
	}

	protected override onLastListener(topic: string): void {
		this.listened.delete(topic)
	}
}
