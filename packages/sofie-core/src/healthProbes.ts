import KoaRouter from '@koa/router'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'
import { getMongoDb } from './collections/mongoConnection.js'
import { isJobWorkerStarted } from './worker/worker.js'

/** How long to wait for MongoDB to answer a ping, before reporting core as not ready */
const MONGO_PING_TIMEOUT = 2_000

/**
 * Endpoints for kubernetes or other orchestrators to probe, matching the ones the gateways expose.
 * They are at fixed paths regardless of ROOT_URL, so the probes don't depend on how core is deployed.
 * The http server only starts listening once startup has completed, so neither needs to check for that.
 * See https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes
 */
export function createHealthProbeRouter(): KoaRouter {
	const router = new KoaRouter()

	// Liveness: core is able to respond. Nothing else is checked, as restarting core would not fix it
	router.get('/healthz', async (ctx) => {
		ctx.body = 'OK'
	})

	// Readiness: core is able to do its job
	router.get('/readyz', async (ctx) => {
		const reasons = await getNotReadyReasons()
		if (reasons.length) {
			ctx.status = 503
			ctx.body = reasons.join(', ')
		} else {
			ctx.body = 'READY'
		}
	})

	return router
}

async function getNotReadyReasons(): Promise<string[]> {
	const reasons: string[] = []

	if (!isJobWorkerStarted()) reasons.push('Worker threads have not started')

	const mongoProblem = await pingMongo()
	if (mongoProblem) reasons.push(mongoProblem)

	return reasons
}

/** @returns Why MongoDB is not usable, or null if it answered */
async function pingMongo(): Promise<string | null> {
	// Abort the ping if it takes too long, rather than leaving it to wait forever on a connection from the pool.
	// Only the connection it was using is closed
	const signal = AbortSignal.timeout(MONGO_PING_TIMEOUT)
	try {
		await getMongoDb().command({ ping: 1 }, { signal })
		return null
	} catch (e) {
		if (signal.aborted) return `MongoDB did not answer within ${MONGO_PING_TIMEOUT}ms`
		return `MongoDB ping failed: ${stringifyError(e)}`
	}
}
