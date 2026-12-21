import { createRequire } from 'node:module'
import { stringifyError } from '@sofie-automation/server-core-integration'
import type * as Winston from 'winston'
import packageInfo from '../package.json' with { type: 'json' }

const require = createRequire(import.meta.url)

export function getVersions(logger: Winston.Logger): { [packageName: string]: string } {
	const versions: { [packageName: string]: string } = {}

	if (packageInfo.version) versions['_process'] = packageInfo.version

	const pkgNames = [
		'timeline-state-resolver',
		'atem-connection',
		'atem-state',
		'casparcg-connection',
		'casparcg-state',
		'emberplus-connection',
		'superfly-timeline',
	]
	try {
		for (const pkgName of pkgNames) {
			try {
				const pkgInfo = require(`${pkgName}/package.json`)
				versions[pkgName] = pkgInfo.version || 'N/A'
			} catch (e) {
				logger.error(`Failed to load package.json for lib "${pkgName}": ${stringifyError(e)}`)
			}
		}
	} catch (e) {
		logger.error(e)
	}
	return versions
}
