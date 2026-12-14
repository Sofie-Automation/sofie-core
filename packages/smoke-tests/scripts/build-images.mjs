// Builds the images for the smoke tests, see docker-compose.yml.
// A service whose image is overridden is skipped, as building it would replace the image selected for testing
import { execFileSync } from 'node:child_process'
import path from 'node:path'

/** The services which are built, and the variable which overrides the image of each */
const SERVICES = {
	core: 'SOFIE_CORE_IMAGE',
	'playout-gateway': 'SOFIE_PLAYOUT_GATEWAY_IMAGE',
	'mos-gateway': 'SOFIE_MOS_GATEWAY_IMAGE',
	'live-status-gateway': 'SOFIE_LIVE_STATUS_GATEWAY_IMAGE',
}

const toBuild = []
for (const [service, variable] of Object.entries(SERVICES)) {
	if (process.env[variable]) {
		console.log(`${variable} is set, not building ${service}`)
	} else {
		toBuild.push(service)
	}
}

if (toBuild.length) {
	const composeFile = path.join(import.meta.dirname, '../docker-compose.yml')
	execFileSync('docker', ['compose', '-f', composeFile, 'build', ...toBuild], { stdio: 'inherit' })
}
