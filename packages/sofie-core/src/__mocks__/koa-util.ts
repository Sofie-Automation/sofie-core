import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import Koa from 'koa'
import type KoaRouter from '@koa/router'

export interface MockContextOptions {
	method?: string
	url?: string
	headers?: Record<string, string>
	/** Set as `ctx.request.body`, as if a body parser had run */
	requestBody?: unknown
}

/** A koa context, with the `request.body` a body parser would add */
export type MockContext = Koa.ParameterizedContext & { request: { body?: unknown } }

/**
 * Create a real koa context for a request, without a server or network.
 * The response is never sent, so what the middleware set can be inspected on the returned context.
 */
export function createMockContext(options: MockContextOptions = {}): MockContext {
	const req = new IncomingMessage(new Socket())
	req.method = options.method ?? 'GET'
	req.url = options.url ?? '/'
	for (const [name, value] of Object.entries<string>(options.headers ?? {})) {
		req.headers[name.toLowerCase()] = value
	}

	const ctx: MockContext = new Koa().createContext(req, new ServerResponse(req))
	ctx.request.body = options.requestBody

	return ctx
}

export async function callKoaRoute(router: KoaRouter, options: MockContextOptions): Promise<MockContext> {
	const routes = router.routes()

	const ctx = createMockContext(options)

	await routes(ctx as any, async () => null)

	return ctx
}
