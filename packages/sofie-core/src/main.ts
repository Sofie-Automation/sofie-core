/**
 * This file is the entry-point for Meteor's server side
 */

// Setup logging
import { logger } from './logging.js'
console.log('startup')

// App imports
import * as fs from 'fs/promises'
import { MethodRegistry } from './methodRegistry.js'
import { registerAllApiMethods } from './methodRegistrations.js'
import { PublicationRegistry } from './publicationRegistry.js'
import { registerAllPublications } from './publicationRegistrations.js'
import { bindRestApiRouter } from './api/rest/api.js'
import { startupVerifyAllMethods } from './security/securityVerify.js'
import { closeAllDdpConnections, createDdpConnectionRegistry, startStandaloneDdpServer } from './ddp-server/index.js'
import { makeMeteorCallForRegistry } from './api/meteorCall.js'
import { createMeteorTriggersContext } from './api/deviceTriggers/triggersContext.js'
import { startDeviceTriggersObserver } from './api/deviceTriggers/observer.js'
import { bindLogoRouter } from './logo.js'
import { setupPrometheusMetrics } from '@sofie-automation/corelib/dist/prometheus'
import { startCronjobs } from './cronjobs.js'
import { startTimeJumpDetector } from './systemTime.js'
import { bindWebManifestRouter } from './webmanifest.js'
import { startPerformanceMonitor } from './performanceMonitor.js'
import { createIndexes } from './api/system.js'
import { startMediaObjectDurationMonitor } from './api/ingest/rundownInput.js'
import { startStudioMappingsHashObserver } from './api/studio/api.js'
import { describeRunMode, isInDevelopmentMode, isInTestMode } from './lib.js'
import { closeMongo, connectMongo } from './collections/mongoConnection.js'
import { bindServiceMessagesRouter } from './api/serviceMessages/api.js'
import { bindSystemStatusRouter } from './systemStatus/api.js'
import { startRundownVersionHashObservers } from './collections/index.js'
import { startJobWorkerParent, stopJobWorkerParent } from './worker/worker.js'
import { startBlueprintConfigPresetObservers } from './api/blueprintConfigPresets.js'
import { startExternalMessageQueueStatusMonitor } from './api/ExternalMessageQueue.js'
import { markAllPeripheralDevicesOffline } from './Connections.js'
import { createKoaApp } from './api/rest/koa.js'
import { createHttpServer, listenHttpServer, stopAcceptingConnections } from './httpServer.js'
import {
	getSystemStorePath,
	initializeCoreSystem,
	RelevantSystemVersions,
	setupSystemStatusObservers,
	startApmInstrumenting,
	updateLoggerLevel,
} from './coreSystem/index.js'
import { CURRENT_SYSTEM_VERSION } from './migration/currentSystemVersion.js'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'

// Register all migration steps
import './migration/migrations.js'
import { USER_PERMISSIONS_HEADER } from './security/auth.js'
import { JOB_DRAIN_TIMEOUT, registerShutdownHandler } from './shutdown.js'
import { stopAllCollectionChangeFeeds } from './collections/changeStream/collectionChangeFeed.js'
import type { Server as HttpServer } from 'node:http'

// Build and populate the method registry
const methodRegistry = new MethodRegistry()
registerAllApiMethods(methodRegistry)

// Build and populate the publication registry
const publicationRegistry = new PublicationRegistry()
registerAllPublications(publicationRegistry)

// The registry of live DDP sessions, shared between the DDP server and the performance monitor
const ddpConnectionRegistry = createDdpConnectionRegistry()

// Created during startup. Shutdown copes with it not existing yet
let httpServer: HttpServer | undefined

registerShutdownHandler(async () => {
	const closeRemainingHttpConnections = stopAcceptingConnections(httpServer)
	// Clients stay connected while the jobs drain, so they still receive the results
	await stopJobWorkerParent(JOB_DRAIN_TIMEOUT)
	// This marks the devices of the connections as offline, so must complete before mongo is closed
	await closeAllDdpConnections(ddpConnectionRegistry)
	await closeRemainingHttpConnections?.()
	await stopAllCollectionChangeFeeds()
	await closeMongo()
})

;(async () => {
	console.log('process started') // This is a message all Sofie processes log upon startup

	logger.info(`Core starting up`)
	logger.info(`Core system version: "${CURRENT_SYSTEM_VERSION}"`)
	logger.info(`Core running in ${describeRunMode()}`)

	if (global.gc) {
		logger.info(`Manual garbage-collection is enabled`)
	} else {
		logger.warn(
			`Enable garbage-collection by passing --expose_gc to node in prod or set SERVER_NODE_OPTIONS=--expose_gc in dev`
		)
	}

	if (!isInTestMode()) {
		// Ensure the storepath exists
		const storePath = getSystemStorePath()
		logger.info(`Using storePath: ${storePath}`)
		await fs.mkdir(storePath, { recursive: true })
	}

	const versions = await RelevantSystemVersions
	for (const [name, version] of Object.entries<string>(versions)) {
		logger.info(`Core package ${name} version: "${version}"`)
	}

	// Setup MongoDB connection
	await connectMongo()
	createIndexes() // Ensure indexes are created on startup:

	await markAllPeripheralDevicesOffline()
	const startupCoreSystem = await initializeCoreSystem() // Ensure the core system is initialized
	updateLoggerLevel(startupCoreSystem, true)
	startApmInstrumenting(startupCoreSystem)

	bindRestApiRouter(methodRegistry, publicationRegistry)
	bindLogoRouter()
	bindWebManifestRouter()
	bindServiceMessagesRouter()
	bindSystemStatusRouter()

	await startJobWorkerParent()

	if (isInDevelopmentMode()) startupVerifyAllMethods(methodRegistry)

	setupPrometheusMetrics('meteor')

	// Start observing studios for device triggers, dispatching their actions through the method registry
	const meteorCallForTriggers = makeMeteorCallForRegistry(methodRegistry, () => ({
		connection: {
			// This is a workaround for triggering actions using input-gateway,
			// where the connection-context isn't provided to the triggerContext,
			// since the trigger action does MeteorCall server-side.
			// This context passes the auth.
			// Long term, this should be replaced with some non-meteor connection-context.
			id: 'fakeConnectionId',
			signal: new AbortController().signal, // noop signal for tests
			close: () => {
				throw new Error('Not implemented')
			},
			onClose: () => {
				throw new Error('Not implemented')
			},
			clientAddress: '127.0.0.1',
			httpHeaders: {
				// Allow all studio actions
				[USER_PERMISSIONS_HEADER]: 'studio',
			},
		},
		unblock: () => undefined,
	}))
	await startDeviceTriggersObserver((getCache) => createMeteorTriggersContext(meteorCallForTriggers, getCache))
	await Promise.all([
		setupSystemStatusObservers(),
		startMediaObjectDurationMonitor(),
		startStudioMappingsHashObserver(),
		startRundownVersionHashObservers(),
		startBlueprintConfigPresetObservers(),
		startExternalMessageQueueStatusMonitor(),
	])

	startCronjobs()
	startPerformanceMonitor(ddpConnectionRegistry)

	// Build the http server and everything mounted on it, then start listening once it is all attached
	httpServer = createHttpServer(createKoaApp())
	startStandaloneDdpServer(methodRegistry, publicationRegistry, ddpConnectionRegistry, httpServer)
	await listenHttpServer(httpServer)

	// Ensure all the publications were registered at startup
	if (isInDevelopmentMode()) publicationRegistry.verifyAllPublicationsRegistered()

	startTimeJumpDetector()
})().catch((e) => {
	logger.error(`Startup failed: ${stringifyError(e)}`)

	// eslint-disable-next-line n/no-process-exit
	process.exit(1)
})
