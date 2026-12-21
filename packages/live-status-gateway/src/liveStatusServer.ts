import type { Logger } from 'winston'
import type { CoreHandler } from './coreHandler.js'
import { type WebSocket, WebSocketServer } from 'ws'
import { StudioHandler } from './collections/studioHandler.js'
import { ShowStyleBaseHandler } from './collections/showStyleBaseHandler.js'
import { ShowStyleBasesHandler } from './collections/showStyleBasesHandler.js'
import { PlaylistHandler, type PlaylistsHandler } from './collections/playlistHandler.js'
import { RundownHandler } from './collections/rundownHandler.js'
import { RundownsHandler } from './collections/rundownsHandler.js'
import { SegmentHandler } from './collections/segmentHandler.js'
// import { PartHandler } from './collections/part.js'
import { PartInstancesHandler } from './collections/partInstancesHandler.js'
import { AdLibActionsHandler } from './collections/adLibActionsHandler.js'
import { GlobalAdLibActionsHandler } from './collections/globalAdLibActionsHandler.js'
import { RootChannel } from './topics/root.js'
import { StudioTopic } from './topics/studioTopic.js'
import { ActivePlaylistTopic } from './topics/activePlaylistTopic.js'
import { AdLibsHandler } from './collections/adLibsHandler.js'
import { GlobalAdLibsHandler } from './collections/globalAdLibsHandler.js'
import { SegmentsTopic } from './topics/segmentsTopic.js'
import { SegmentsHandler } from './collections/segmentsHandler.js'
import { PartHandler } from './collections/partHandler.js'
import { PartsHandler } from './collections/partsHandler.js'
import { PieceInstancesHandler } from './collections/pieceInstancesHandler.js'
import { AdLibsTopic } from './topics/adLibsTopic.js'
import { ActivePiecesTopic } from './topics/activePiecesTopic.js'
import { SubscriptionName } from '@sofie-automation/live-status-gateway-api'
import { PieceContentStatusesHandler } from './collections/pieceContentStatusesHandler.js'
import { PlaylistTimingStatesHandler } from './collections/playlistTimingStatesHandler.js'
import { PackagesTopic } from './topics/packagesTopic.js'
import { BucketsHandler } from './collections/bucketsHandler.js'
import { BucketAdLibsHandler } from './collections/bucketAdLibsHandler.js'
import { BucketAdLibActionsHandler } from './collections/bucketAdLibActionsHandler.js'
import { BucketsTopic } from './topics/bucketsTopic.js'
import { NotificationsHandler } from './collections/notifications/notificationsHandler.js'
import { NotificationsTopic } from './topics/notificationsTopic.js'
import { PlaylistNotificationsHandler } from './collections/notifications/playlistNotificationsHandler.js'
import { RundownNotificationsHandler } from './collections/notifications/rundownNotificationsHandler.js'
import { SegmentNotesHandler } from './collections/notifications/segmentNotesHandler.js'
import { wsConnectionsGauge } from './wsMetrics.js'
import { ResolvedPlaylistTopic } from './topics/resolvedPlaylistTopic.js'
import { PartInstancesInPlaylistHandler } from './collections/partInstancesInPlaylistHandler.js'
import { PiecesInPlaylistHandler } from './collections/piecesInPlaylistHandler.js'
import { PieceInstancesInPlaylistHandler } from './collections/pieceInstancesInPlaylistHandler.js'

export interface CollectionHandlers {
	studioHandler: StudioHandler
	showStyleBaseHandler: ShowStyleBaseHandler
	showStyleBasesHandler: ShowStyleBasesHandler
	playlistHandler: PlaylistHandler
	playlistsHandler: PlaylistsHandler
	rundownHandler: RundownHandler
	rundownsHandler: RundownsHandler
	segmentsHandler: SegmentsHandler
	segmentHandler: SegmentHandler
	partsHandler: PartsHandler
	partHandler: PartHandler
	partInstancesHandler: PartInstancesHandler
	partInstancesInPlaylistHandler: PartInstancesInPlaylistHandler
	pieceInstancesHandler: PieceInstancesHandler
	piecesInPlaylistHandler: PiecesInPlaylistHandler
	pieceInstancesInPlaylistHandler: PieceInstancesInPlaylistHandler
	adLibActionsHandler: AdLibActionsHandler
	adLibsHandler: AdLibsHandler
	globalAdLibActionsHandler: GlobalAdLibActionsHandler
	globalAdLibsHandler: GlobalAdLibsHandler
	playlistNotificationsHandler: PlaylistNotificationsHandler
	rundownNotificationsHandler: RundownNotificationsHandler
	notificationsHandler: NotificationsHandler
	segmentNotesHandler: SegmentNotesHandler
	pieceContentStatusesHandler: PieceContentStatusesHandler
	playlistTimingStatesHandler: PlaylistTimingStatesHandler
	bucketsHandler: BucketsHandler
	bucketAdLibsHandler: BucketAdLibsHandler
	bucketAdLibActionsHandler: BucketAdLibActionsHandler
}

export class LiveStatusServer {
	_logger: Logger
	_coreHandler: CoreHandler
	_clients: Set<WebSocket> = new Set()
	private _wss: WebSocketServer | undefined

	constructor(logger: Logger, coreHandler: CoreHandler) {
		this._logger = logger
		this._coreHandler = coreHandler
	}

	async init(): Promise<void> {
		this._logger.info('Initializing WebSocket server...')

		const rootChannel = new RootChannel(this._logger)

		const studioHandler = new StudioHandler(this._logger, this._coreHandler)
		const showStyleBaseHandler = new ShowStyleBaseHandler(this._logger, this._coreHandler)
		const showStyleBasesHandler = new ShowStyleBasesHandler(this._logger, this._coreHandler)
		const playlistHandler = new PlaylistHandler(this._logger, this._coreHandler)
		const playlistsHandler = playlistHandler.playlistsHandler
		const rundownsHandler = new RundownsHandler(this._logger, this._coreHandler)
		const rundownHandler = new RundownHandler(this._logger, this._coreHandler, rundownsHandler)
		const segmentsHandler = new SegmentsHandler(this._logger, this._coreHandler)
		const segmentHandler = new SegmentHandler(this._logger, this._coreHandler, segmentsHandler)
		const partsHandler = new PartsHandler(this._logger, this._coreHandler)
		const partHandler = new PartHandler(this._logger, this._coreHandler, partsHandler)
		const partInstancesHandler = new PartInstancesHandler(this._logger, this._coreHandler)
		const partInstancesInPlaylistHandler = new PartInstancesInPlaylistHandler(this._logger, this._coreHandler)
		const piecesInPlaylistHandler = new PiecesInPlaylistHandler(this._logger, this._coreHandler)
		const pieceInstancesHandler = new PieceInstancesHandler(this._logger, this._coreHandler)
		const pieceInstancesInPlaylistHandler = new PieceInstancesInPlaylistHandler(this._logger, this._coreHandler)
		const adLibActionsHandler = new AdLibActionsHandler(this._logger, this._coreHandler)
		const adLibsHandler = new AdLibsHandler(this._logger, this._coreHandler)
		const globalAdLibActionsHandler = new GlobalAdLibActionsHandler(this._logger, this._coreHandler)
		const globalAdLibsHandler = new GlobalAdLibsHandler(this._logger, this._coreHandler)
		const playlistNotificationsHandler = new PlaylistNotificationsHandler(this._logger, this._coreHandler)
		const rundownNotificationsHandler = new RundownNotificationsHandler(this._logger, this._coreHandler)
		const notificationsHandler = new NotificationsHandler(this._logger, this._coreHandler)
		const segmentNotesHandler = new SegmentNotesHandler(this._logger, this._coreHandler)
		const pieceContentStatusesHandler = new PieceContentStatusesHandler(this._logger, this._coreHandler)
		const playlistTimingStatesHandler = new PlaylistTimingStatesHandler(this._logger, this._coreHandler)
		const bucketsHandler = new BucketsHandler(this._logger, this._coreHandler)
		const bucketAdLibsHandler = new BucketAdLibsHandler(this._logger, this._coreHandler)
		const bucketAdLibActionsHandler = new BucketAdLibActionsHandler(this._logger, this._coreHandler)

		const handlers: CollectionHandlers = {
			studioHandler,
			showStyleBaseHandler,
			showStyleBasesHandler,
			playlistHandler,
			playlistsHandler,
			rundownHandler,
			rundownsHandler,
			segmentsHandler,
			segmentHandler,
			partsHandler,
			partHandler,
			partInstancesHandler,
			partInstancesInPlaylistHandler,
			pieceInstancesHandler,
			piecesInPlaylistHandler,
			pieceInstancesInPlaylistHandler,
			adLibActionsHandler,
			adLibsHandler,
			globalAdLibActionsHandler,
			globalAdLibsHandler,
			playlistNotificationsHandler,
			rundownNotificationsHandler,
			notificationsHandler,
			segmentNotesHandler,
			pieceContentStatusesHandler,
			playlistTimingStatesHandler,
			bucketsHandler,
			bucketAdLibsHandler,
			bucketAdLibActionsHandler,
		}

		for (const handlerName in handlers) {
			handlers[handlerName as keyof CollectionHandlers].init(handlers)
		}

		const studioTopic = new StudioTopic(this._logger, handlers)
		const activePiecesTopic = new ActivePiecesTopic(this._logger, handlers)
		const activePlaylistTopic = new ActivePlaylistTopic(this._logger, handlers)
		const segmentsTopic = new SegmentsTopic(this._logger, handlers)
		const resolvedPlaylistTopic = new ResolvedPlaylistTopic(this._logger, handlers)
		const adLibsTopic = new AdLibsTopic(this._logger, handlers)
		const notificationsTopic = new NotificationsTopic(this._logger, handlers)
		const packageStatusTopic = new PackagesTopic(this._logger, handlers)
		const bucketsTopic = new BucketsTopic(this._logger, handlers)

		rootChannel.addTopic(SubscriptionName.STUDIO, studioTopic)
		rootChannel.addTopic(SubscriptionName.ACTIVE_PLAYLIST, activePlaylistTopic)
		rootChannel.addTopic(SubscriptionName.RESOLVED_PLAYLIST, resolvedPlaylistTopic)
		rootChannel.addTopic(SubscriptionName.ACTIVE_PIECES, activePiecesTopic)
		rootChannel.addTopic(SubscriptionName.SEGMENTS, segmentsTopic)
		rootChannel.addTopic(SubscriptionName.AD_LIBS, adLibsTopic)
		rootChannel.addTopic(SubscriptionName.NOTIFICATIONS, notificationsTopic)
		rootChannel.addTopic(SubscriptionName.RESERVED_PACKAGES, packageStatusTopic)
		rootChannel.addTopic(SubscriptionName.BUCKETS, bucketsTopic)

		const wss = new WebSocketServer({ port: 8080 })
		this._wss = wss
		wss.on('connection', (ws, request) => {
			this._logger.info(`WebSocket connection requested for path '${request.url}'`)

			ws.on('close', () => {
				this._logger.info(`Closing websocket`)
				rootChannel.removeSubscriber(ws)
				this._clients.delete(ws)
				wsConnectionsGauge.set(this._clients.size)
			})
			this._clients.add(ws)
			wsConnectionsGauge.set(this._clients.size)

			if (typeof request.url === 'string' && request.url === '/') {
				rootChannel.addSubscriber(ws)
				ws.on('message', (data) => rootChannel.processMessage(ws, data))
			} else {
				this._logger.error(`WebSocket connection request for unsupported path '${request.url}'`)
			}
		})
		wss.on('close', () => {
			this._logger.info(`WebSocket connection closed`)
			rootChannel.close()
		})
		wss.on('error', (err) => this._logger.error(err.message))

		this._logger.info('WebSocket server initialized')
	}

	/** Disconnect all clients and stop the websocket server */
	async close(): Promise<void> {
		const wss = this._wss
		if (!wss) return
		this._wss = undefined

		// Closing the server doesn't close existing connections, so tell the clients we are going away
		for (const ws of this._clients) {
			ws.close(1001, 'Server shutting down')
		}

		await new Promise<void>((resolve, reject) => wss.close((err) => (err ? reject(err) : resolve())))
	}
}
