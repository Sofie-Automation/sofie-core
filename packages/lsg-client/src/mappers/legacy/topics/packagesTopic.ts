import type { PackagesEvent } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType } from '#lsg-client/contracts/entities.js'
import type { Snapshot } from '#lsg-client/mappers/legacy/snapshot.js'
import { TopicMapper } from '#lsg-client/mappers/legacy/topicMapper.js'

/** The status of the packages the pieces and adLibs of the active playlist use. */
export class PackagesTopic extends TopicMapper<'packages'> {
	constructor() {
		super('packages', [EntityType.PACKAGE])
	}

	protected map({ rundownPlaylistId: playlistId, packages }: PackagesEvent, snapshot: Snapshot): void {
		this.playlistId = playlistId
		// No playlist id: no playlist is active.
		if (playlistId === null) return

		for (const pkg of packages) {
			// Two unnamed packages of one piece would share an id, and the snapshot would keep only the last.
			const id = `${pkg.pieceOrAdLibId}:${pkg.packageName ?? ''}`
			snapshot.add(EntityType.PACKAGE, { ...pkg, id, playlistId }, { playlistId })
		}
	}
}
