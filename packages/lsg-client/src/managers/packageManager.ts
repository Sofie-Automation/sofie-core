import { BaseManager } from './base.js'
import { Package } from '#lsg-client/structures/package.js'
import type { PackageEntity } from '#lsg-client/contracts/entities.js'
import { SofieClient } from '#lsg-client/client/index.js'

export class PackageManager extends BaseManager<Package, PackageEntity> {
	protected override readonly events = {
		create: 'packageCreate',
		update: 'packageUpdate',
		delete: 'packageDelete',
	} as const

	constructor(client: SofieClient) {
		super(client, Package)
		this.linkToParent(client.playlists, 'playlistId')
	}

	/** Packages have no rank: they keep the order they arrived in. */
	protected override rankOf(): number {
		return 0
	}

	// Only on update: a created or deleted package has no status to change from or to.
	protected override onUpdate(old: Package, current: Package): void {
		if (old.status !== current.status) this.emit('packageStatusChange', current, old.status)
	}
}
