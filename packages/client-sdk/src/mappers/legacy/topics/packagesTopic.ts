import type { PackagesEvent } from '@sofie-automation/live-status-gateway-api/dist'
import { EntityType } from '#client-sdk/contracts/entities.js'
import type { Snapshot } from '#client-sdk/mappers/legacy/snapshot.js'
import { TopicMapper } from '#client-sdk/mappers/legacy/topicMapper.js'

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
			// Core sets packageName only once the package is found (or to the mock's preview URL), so the name changes with availability.
			// The id then changes too, so availability changes arrive as delete + create and packageStatusChange doesn't fire.
			// Core needs fixing: packageName should stay the same whatever the status.
			const id = `${pkg.pieceOrAdLibId}:${pkg.packageName ?? ''}`
			snapshot.add(EntityType.PACKAGE, { ...pkg, id, playlistId }, { playlistId })
		}
	}
}
