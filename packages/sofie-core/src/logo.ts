import * as fs from 'fs'
import { public_dir } from './lib.js'
import { getCoreSystemSettingsAsync } from './coreSystem/collection.js'
import { SofieLogo } from '@sofie-automation/shared-lib/dist/core/model/CoreSystemSettings'
import KoaRouter from '@koa/router'
import { bindKoaRouter } from './api/rest/koa.js'

export function bindLogoRouter(): KoaRouter {
	const logoRouter = new KoaRouter()

	logoRouter.get('/', async (ctx) => {
		// The logos are shipped as part of the webui, so there is nothing to serve when it is not served
		if (!public_dir) {
			ctx.status = 404
			return
		}

		const settings = await getCoreSystemSettingsAsync()
		const logo = settings?.logo ?? SofieLogo.Default

		const paths: Record<SofieLogo, string> = {
			[SofieLogo.Default]: '/images/sofie-logo-default.svg',
			[SofieLogo.Pride]: '/images/sofie-logo-pride.svg',
			[SofieLogo.Norway]: '/images/sofie-logo-norway.svg',
			[SofieLogo.Christmas]: '/images/sofie-logo-christmas.svg',
		}

		const stream = fs.createReadStream(public_dir + paths[logo])

		ctx.set('Content-Type', 'image/svg+xml')
		ctx.set('Cache-Control', `public, maxage=600, immutable`)
		ctx.statusCode = 200
		ctx.body = stream
	})

	bindKoaRouter(logoRouter, '/images/sofie-logo.svg')

	return logoRouter
}
