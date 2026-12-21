import { Logger } from 'winston'
import { WebSocket } from 'ws'
import { unprotectString } from '@sofie-automation/shared-lib/dist/lib/protectedString'
import { DBStudio } from '@sofie-automation/corelib/dist/dataModel/Studio'
import { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { literal } from '@sofie-automation/shared-lib/dist/lib/lib'
import { StudioEvent, PlaylistStatus, PlaylistActivationStatus } from '@sofie-automation/live-status-gateway-api'
import { WebSocketTopicBase, WebSocketTopic } from '../wsHandler.js'
import { CollectionHandlers } from '../liveStatusServer.js'
import _ from 'underscore'

export class StudioTopic extends WebSocketTopicBase implements WebSocketTopic {
	private _studio: DBStudio | undefined
	private _playlists: PlaylistStatus[] = []
	private _lastSentStatus: StudioEvent | undefined

	constructor(logger: Logger, handlers: CollectionHandlers) {
		super(StudioTopic.name, logger)

		handlers.studioHandler.subscribe(this.onStudioUpdate)
		handlers.playlistsHandler.subscribe(this.onPlaylistsUpdate)
	}

	sendStatus(subscribers: Iterable<WebSocket>): void {
		this.sendMessage(subscribers, this.studioStatus())
	}

	private studioStatus(): StudioEvent {
		return this._studio
			? {
					event: 'studio',
					id: unprotectString(this._studio._id),
					name: this._studio.name,
					playlists: this._playlists,
				}
			: {
					event: 'studio',
					id: null,
					name: '',
					playlists: [],
				}
	}

	private onStudioUpdate = (studio: DBStudio | undefined): void => {
		this.logUpdateReceived('studio', `studioId ${studio?._id}`)
		this._studio = studio
		this.sendStatusToAll()
	}

	private onPlaylistsUpdate = (rundownPlaylists: DBRundownPlaylist[] | undefined): void => {
		this.logUpdateReceived('playlists')
		this._playlists =
			rundownPlaylists?.map((p) => {
				let activationStatus: PlaylistActivationStatus =
					p.activationId === undefined
						? PlaylistActivationStatus.DEACTIVATED
						: PlaylistActivationStatus.ACTIVATED
				if (p.activationId && p.rehearsal) activationStatus = PlaylistActivationStatus.REHEARSAL
				return literal<PlaylistStatus>({
					id: unprotectString(p._id),
					externalId: p.externalId,
					name: p.name,
					activationStatus: activationStatus,
				})
			}) ?? []
		this.sendStatusToAll()
	}

	// The whole message is compared, so a change to the studio itself (e.g. its name) is sent too.
	protected sendStatusToAll = (): void => {
		const status = this.studioStatus()
		if (_.isEqual(status, this._lastSentStatus)) return
		this.sendMessage(this._subscribers, status)
		this._lastSentStatus = status
	}
}
