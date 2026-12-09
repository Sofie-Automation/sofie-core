import { setTimeout as sleep } from 'node:timers/promises'

/** Side-effects to run as standalone-DDP connections open and close (metrics, device online/offline). */
export interface ConnectionLifecycleHooks {
	onOpen(connectionId: string, clientAddress: string): void
	onClose(connectionId: string, clientAddress: string): void
}

/** A snapshot of a single subscription, for debugging/diagnostics. */
export interface DdpSubscriptionDebugData {
	name: string
	/** Number of documents this subscription has published, by collection name. */
	documents: Record<string, number>
}

/** A snapshot of a single session, for debugging/diagnostics. */
export interface DdpSessionDebugData {
	id: string
	clientAddress: string
	subscriptions: DdpSubscriptionDebugData[]
	/** Number of documents in this session's merge box (deduplicated across subscriptions). */
	mergedDocumentCount: number
}

/** The slice of a session the registry needs: identity, plus a diagnostics snapshot. */
export interface TrackedDdpSession {
	readonly connection: {
		readonly id: string
		readonly clientAddress: string
	}
	getDebugData(): DdpSessionDebugData
	close(): void
	/** Resolves once the methods currently running for this session have completed */
	waitForRunningMethods(): Promise<void>
}

/**
 * Tracks the live sessions on the standalone DDP server, and (in production) drives the shared
 * connection lifecycle side-effects — the `sofie_meteor_ddp_connections_total` gauge and marking
 * PeripheralDevices offline on close — via injected hooks. The hooks are injected (rather than imported
 * directly) so unit tests can exercise the session lifecycle without the DB/metrics machinery.
 */
export class DdpConnectionRegistry {
	private readonly sessions = new Map<string, TrackedDdpSession>()
	/** Accepted sessions which haven't completed the DDP handshake yet */
	private readonly pendingSessions = new Set<TrackedDdpSession>()
	private closing = false

	constructor(private readonly hooks: ConnectionLifecycleHooks) {}

	/**
	 * Track a newly accepted session, which hasn't completed the DDP handshake yet
	 * @returns false when shutting down, in which case the session must be closed
	 */
	accept(session: TrackedDdpSession): boolean {
		if (this.closing) return false
		this.pendingSessions.add(session)
		return true
	}

	/**
	 * Track a session which has completed the DDP handshake
	 * @returns false when shutting down, in which case the session must be closed
	 */
	add(session: TrackedDdpSession): boolean {
		this.pendingSessions.delete(session)
		if (this.closing) return false

		this.sessions.set(session.connection.id, session)
		this.hooks.onOpen(session.connection.id, session.connection.clientAddress)
		return true
	}

	remove(session: TrackedDdpSession): void {
		this.pendingSessions.delete(session)
		if (!this.sessions.delete(session.connection.id)) return
		this.hooks.onClose(session.connection.id, session.connection.clientAddress)
	}

	get size(): number {
		return this.sessions.size
	}

	/**
	 * Close every session and refuse any new ones, when shutting down.
	 * @param methodDrainTimeout How long to give the methods still running for the sessions to complete
	 * @returns Resolves once onClose has been called for every session
	 */
	async closeAll(methodDrainTimeout: number): Promise<void> {
		this.closing = true

		// Closing a session removes it, so iterate over a copy
		for (const session of Array.from(this.pendingSessions)) {
			session.close()
		}

		// onClose is delayed until each session's running methods have completed, as a method still running (eg a
		// device initializing) could otherwise mark a device as online again, after onClose marked it as offline.
		// Removing the sessions first stops close() from calling onClose itself
		const sessions = Array.from(this.sessions.values())
		this.sessions.clear()
		await Promise.all(
			sessions.map(async (session) => {
				session.close()
				await Promise.race([
					session.waitForRunningMethods(),
					sleep(methodDrainTimeout, undefined, { ref: false }),
				])
				this.hooks.onClose(session.connection.id, session.connection.clientAddress)
			})
		)
	}

	/** Snapshot every live session, for the performance monitor's debugging dump. */
	getDebugData(): DdpSessionDebugData[] {
		return Array.from(this.sessions.values(), (session) => session.getDebugData())
	}
}
