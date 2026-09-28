import yaml from 'js-yaml'
import fs from 'node:fs'
import path from 'node:path'

export default async function globalSetup() {
	// Read the required URL from the API yaml file
	const doc = yaml.load(fs.readFileSync(path.join(import.meta.dirname, 'api/actions.yaml'), 'utf8'))

	// Test whether the current server is a test server
	if (!process.env.SERVER_TYPE) {
		process.env.SERVER_TYPE = 'TEST'
	}

	const envPort = Number(process.env.SERVER_PORT)
	const defaultPort = Number.isNaN(envPort) ? 3000 : envPort

	if (!process.env.SERVER_URL) {
		process.env.SERVER_URL = `http://localhost:${defaultPort}/api/v1.0`
	}

	await fetch(`${process.env.SERVER_URL}/`).catch(() => {
		console.log('Connecting to Sofie Actions server')
		process.env.SERVER_TYPE = 'SOFIE'
		process.env.SERVER_URL = doc.servers[0].url
	})
}
