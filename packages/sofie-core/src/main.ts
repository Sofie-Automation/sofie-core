/**
 * This file is the entry-point for Meteor's server side
 */

// Setup logging
import { logger } from './logging'
console.log('startup')

// App imports
import * as fs from 'fs/promises'
import { MethodRegistry } from './methodRegistry'
import { registerAllApiMethods } from './methodRegistrations'
import { PublicationRegistry } from './publicationRegistry'
import { registerAllPublications } from './publicationRegistrations'
import { bindRestApiRouter } from './api/rest/api'
import { startupVerifyAllMethods } from './security/securityVerify'
import { closeAllDdpConnections, createDdpConnectionRegistry, startStandaloneDdpServer } from './ddp-server'
import { makeMeteorCallForRegistry } from './api/meteorCall'
import { createMeteorTriggersContext } from './api/deviceTriggers/triggersContext'
import { startDeviceTriggersObserver } from './api/deviceTriggers/observer'
import { bindLogoRouter } from './logo'
import { setupPrometheusMetrics } from '@sofie-automation/corelib/dist/prometheus'
import { startCronjobs } from './cronjobs'
import { startServerBlueprintUpgradeStatuses } from './publications/blueprintUpgradeStatus/systemStatus'
import { startTimeJumpDetector } from './systemTime'
import { bindWebManifestRouter } from './webmanifest'
import { startPerformanceMonitor } from './performanceMonitor'
import { createIndexes } from './api/system'
import { startMediaObjectDurationMonitor } from './api/ingest/rundownInput'
import { startStudioMappingsHashObserver } from './api/studio/api'
import { describeRunMode, isInDevelopmentMode, isInTestMode } from './lib'
import { closeMongo, connectMongo } from './collections/mongoConnection'
import { bindServiceMessagesRouter } from './api/serviceMessages/api'
import { bindSystemStatusRouter } from './systemStatus/api'
import { startRundownVersionHashObservers } from './collections'
import { startJobWorkerParent, stopJobWorkerParent } from './worker/worker'
import { startBlueprintConfigPresetObservers } from './api/blueprintConfigPresets'
import { startExternalMessageQueueStatusMonitor } from './api/ExternalMessageQueue'
import { markAllPeripheralDevicesOffline } from './Connections'
import { createKoaApp } from './api/rest/koa'
import { createHttpServer, listenHttpServer, stopAcceptingConnections } from './httpServer'
import {
	getSystemStorePath,
	initializeCoreSystem,
	RelevantSystemVersions,
	setupSystemStatusObservers,
	startApmInstrumenting,
	updateLoggerLevel,
} from './coreSystem'
import { CURRENT_SYSTEM_VERSION } from './migration/currentSystemVersion'
import { stringifyError } from '@sofie-automation/shared-lib/dist/lib/stringifyError'

// Register all migration steps
import './migration/migrations'
import { USER_PERMISSIONS_HEADER } from './security/auth'
import { JOB_DRAIN_TIMEOUT, registerShutdownHandler } from './shutdown'
import { stopAllCollectionChangeFeeds } from './collections/changeStream/collectionChangeFeed'
import type { Server as HttpServer } from 'node:http'

// Build and populate the method registry
const methodRegistry = new MethodRegistry()
registerAllApiMethods(methodRegistry)

// Build and populate the publication registry
const publicationRegistry = new PublicationRegistry()
registerAllPublications(publicationRegistry)

// The registry of live DDP sessions, shared between the DDP server and the performance monitor
const ddpConnectionRegistry = createDdpConnectionRegistry()

/**
 * The lifetime of this process. Long-lived observers started below are bound to this signal, so
 * aborting it releases them all. It is aborted on shutdown, and if startup fails.
 */
const processLifetime = new AbortController()

// Created during startup. Shutdown copes with it not existing yet
let httpServer: HttpServer | undefined

registerShutdownHandler(async () => {
	const closeRemainingHttpConnections = stopAcceptingConnections(httpServer)
	// Clients stay connected while the jobs drain, so they still receive the results
	await stopJobWorkerParent(JOB_DRAIN_TIMEOUT)
	// This marks the devices of the connections as offline, so must complete before mongo is closed
	await closeAllDdpConnections(ddpConnectionRegistry)
	await closeRemainingHttpConnections?.()
	// Release the long-lived observers. Not before the jobs have drained, as they can wait on observers
	// such as the rundown version hashes
	processLifetime.abort(new Error('Shutting down'))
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
	await startDeviceTriggersObserver(
		(getCache) => createMeteorTriggersContext(meteorCallForTriggers, getCache),
		processLifetime.signal
	)
	await Promise.all([
		setupSystemStatusObservers(processLifetime.signal),
		startMediaObjectDurationMonitor(processLifetime.signal),
		startStudioMappingsHashObserver(processLifetime.signal),
		startRundownVersionHashObservers(processLifetime.signal),
		startBlueprintConfigPresetObservers(processLifetime.signal),
		startExternalMessageQueueStatusMonitor(processLifetime.signal),
	])

	startServerBlueprintUpgradeStatuses(processLifetime.signal)
	startCronjobs(processLifetime.signal)
	startPerformanceMonitor(ddpConnectionRegistry)

	// Build the http server and everything mounted on it, then start listening once it is all attached
	httpServer = createHttpServer(createKoaApp())
	startStandaloneDdpServer(methodRegistry, publicationRegistry, ddpConnectionRegistry, httpServer)
	await listenHttpServer(httpServer)

	// Ensure all the publications were registered at startup
	if (isInDevelopmentMode()) publicationRegistry.verifyAllPublicationsRegistered()

	startTimeJumpDetector(processLifetime.signal)
})().catch((e) => {
	logger.error(`Startup failed: ${stringifyError(e)}`)

	processLifetime.abort(new Error('Startup failed'))

	// eslint-disable-next-line n/no-process-exit
	process.exit(1)
})
