import { BaseManager } from './base.js'
import { Package } from '#client-sdk/structures/package.js'
import type { PackageEntity } from '#client-sdk/contracts/entities.js'
import { SofieClient } from '#client-sdk/client/index.js'

/** Holds the packages the active playlist expects: read them with get and all. */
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
