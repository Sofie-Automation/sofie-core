import { EntityType } from '#lsg-client/contracts/entities.js'
import type { Unsubscribe } from '#lsg-client/contracts/eventSource.js'
import type { LiveStatusHandlers } from '#lsg-client/connection/lsgConnection.js'
import type { ILegacyLsgSubscribable, LegacyLsgTopic } from '#lsg-client/handlers/legacyLsgHandler.js'
import { Snapshot } from './snapshot.js'

/** The payload of one message of an LSG topic. */
export type LegacyTopicData<K extends LegacyLsgTopic> = LiveStatusHandlers[K][0]

/**
 * Turns the messages of one LSG topic into entities.
 * Every message is a complete snapshot of its topic, so only the latest one is kept.
 */
export abstract class TopicMapper<K extends LegacyLsgTopic> {
	/** The entities of the latest message, while listening. */
	private latestMessage: Snapshot | undefined

	constructor(
		public readonly topic: K,
		/** The entity types this topic's messages produce. */
		public readonly types: readonly EntityType[]
	) {}

	get latest(): Snapshot | undefined {
		return this.latestMessage
	}

	/**
	 * Listens to the topic, calling onMessage after every message it brings.
	 * Stopping forgets the latest message, so its entities drop out.
	 */
	listen(legacy: ILegacyLsgSubscribable, onMessage: () => void): Unsubscribe {
		const stop = legacy.on(this.topic, (...[data]: LiveStatusHandlers[K]) => {
			const snapshot = new Snapshot()
			this.map(data, snapshot)
			this.latestMessage = snapshot
			onMessage()
		})

		return () => {
			stop()
			this.latestMessage = undefined
		}
	}

	/** Drops the latest message, so its entities drop out, while still listening. */
	forget(): void {
		this.latestMessage = undefined
	}

	/** Adds every entity of one message to the snapshot, parents before their children. */
	protected abstract map(data: LegacyTopicData<K>, snapshot: Snapshot): void
}
