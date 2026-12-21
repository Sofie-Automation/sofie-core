import { EntityType } from '#client-sdk/contracts/entities.js'
import type { Unsubscribe } from '#client-sdk/contracts/eventSource.js'
import { GranularEvents, GranularSource, Remove, Upsert } from '#client-sdk/contracts/granularSource.js'
import type { ILegacyLsgSubscribable, LegacyLsgTopic } from '#client-sdk/handlers/legacyLsgHandler.js'
import { Snapshot } from './snapshot.js'
import type { TopicMapper } from './topicMapper.js'
import { ActivePiecesTopic } from './topics/activePiecesTopic.js'
import { ActivePlaylistTopic } from './topics/activePlaylistTopic.js'
import { AdLibsTopic } from './topics/adLibsTopic.js'
import { BucketsTopic } from './topics/bucketsTopic.js'
import { NotificationsTopic } from './topics/notificationsTopic.js'
import { PackagesTopic } from './topics/packagesTopic.js'
import { ResolvedPlaylistTopic } from './topics/resolvedPlaylistTopic.js'
import { SegmentsTopic } from './topics/segmentsTopic.js'
import { StudioTopic } from './topics/studioTopic.js'

/**
 * Turns the monolithic messages of the current LSG topics into granular entity events.
 * Each topic is listened to for as long as anyone listens to any of the entity types it produces.
 * The latest messages of all topics are combined into one snapshot, merging the entities that more than one topic describes.
 * Every change upserts what is new or changed, and removes what no topic has any more.
 */
export class LegacyMapper extends GranularSource {
	private readonly activePlaylist = new ActivePlaylistTopic()
	private readonly resolvedPlaylist = new ResolvedPlaylistTopic()
	private readonly topics: TopicMapper<LegacyLsgTopic>[] = [
		new StudioTopic(),
		this.activePlaylist,
		this.resolvedPlaylist,
		new ActivePiecesTopic(),
		new SegmentsTopic(),
		new AdLibsTopic(),
		new PackagesTopic(),
		new BucketsTopic(),
		new NotificationsTopic(),
	]
	private readonly activeTypes = new Set<EntityType>()
	/** The topics listened to, with the function that stops listening. */
	private readonly listening = new Map<TopicMapper<LegacyLsgTopic>, Unsubscribe>()
	/** The topics listened to whose first message hasn't arrived yet: it only describes what already exists. */
	private readonly awaitingFirst = new Set<TopicMapper<LegacyLsgTopic>>()
	/** The combined snapshot the last events were sent for. */
	private previous = new Snapshot()

	constructor(private readonly legacy: ILegacyLsgSubscribable) {
		super()
	}

	protected override onFirstListener(type: EntityType): void {
		this.activeTypes.add(type)

		for (const topic of this.topicsOf(type)) {
			if (this.listening.has(topic)) continue
			this.awaitingFirst.add(topic)
			this.listening.set(
				topic,
				topic.listen(this.legacy, () => this.update(this.awaitingFirst.delete(topic), topic))
			)
		}

		// Topics already listened to for other types sent their entities of this type before anyone listened to it.
		for (const { type: entryType, entity } of this.previous.all()) {
			if (entryType === type) this.send(type, { type: 'upsert', entity, sync: true })
		}
	}

	protected override onLastListener(type: EntityType): void {
		this.activeTypes.delete(type)

		for (const topic of this.topicsOf(type)) {
			if (topic.types.some((topicType) => this.activeTypes.has(topicType))) continue
			this.listening.get(topic)?.()
			this.listening.delete(topic)
			this.awaitingFirst.delete(topic)
			// The entities only this topic had are removed; merged ones lose its fields.
			this.update(true)
		}
	}

	/** The topics whose messages produce this entity type. */
	private topicsOf(type: EntityType): TopicMapper<LegacyLsgTopic>[] {
		return this.topics.filter((topic) => topic.types.includes(type))
	}

	/**
	 * Combines the latest messages of all topics, and sends what changed since the last time.
	 * sync: the change comes from starting or stopping a topic, not from a change in Sofie.
	 * from: the topic whose message caused the update, if any.
	 */
	private update(sync: boolean, from?: TopicMapper<LegacyLsgTopic>): void {
		// When a topic switches to another playlist, that playlist's entities appear and the previous one's drop out.
		// They all still exist in Sofie, so they're sent as sync. Entities that stay, like the playlists themselves, change as usual.
		let switched = from?.switchedPlaylist ?? false

		// resolvedPlaylist sends nothing once its playlist is no longer active, so its last message would stay forever.
		// A new activePlaylist message tells which playlist is active: a resolved playlist that isn't it is dropped.
		// Only on activePlaylist's messages: a newly activated playlist's resolvedPlaylist can arrive first.
		if (
			from === this.activePlaylist &&
			this.resolvedPlaylist.latest &&
			this.activePlaylist.playlistId !== this.resolvedPlaylist.playlistId
		) {
			this.resolvedPlaylist.forget()
			switched = true
		}

		const next = new Snapshot()
		for (const topic of this.topics) {
			if (topic.latest) next.merge(topic.latest)
		}
		// Only once every topic has added its entities, so an enrichment finds its entity whatever the topic order.
		for (const topic of this.topics) {
			if (topic.latest) next.enrichFrom(topic.latest)
		}

		for (const { type, entity } of next.changedSince(this.previous)) {
			const isNew = !this.previous.has(type, entity.id)
			this.send(type, { type: 'upsert', entity, sync: sync || (switched && isNew) })
		}
		for (const { type, entity, parent } of this.previous.missingFrom(next)) {
			this.send(type, { type: 'remove', id: entity.id, sync: sync || switched, ...parent })
		}

		this.previous = next
	}

	private send(type: EntityType, event: Upsert<EntityType> | Remove<object>): void {
		// A snapshot entry doesn't link its type to its entity, so TypeScript can't check the event against the type.
		this.emit(type, ...([event] as unknown as GranularEvents[EntityType]))
	}
}
