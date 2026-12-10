import {
	useSubscriptionIfEnabled,
	useSubscriptionIfEnabledReadyOnce,
	useSubscriptions,
	useTracker,
} from '../../lib/ReactMeteorData/react-meteor-data'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import type { DBRundown } from '@sofie-automation/corelib/dist/dataModel/Rundown'
import { protectString } from '@sofie-automation/shared-lib/dist/lib/protectedString'
import { MeteorPubSub } from '@sofie-automation/meteor-lib/dist/api/pubsub'
import { meteorSubscribe } from '../../lib/meteorApi'
import type { PartInstanceId, RundownPlaylistId, StudioId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { RundownPlaylists, Rundowns } from '../../collections'
import { RundownPlaylistCollectionUtil } from '../../collections/rundownPlaylistUtil'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import { useRundownAndShowStyleIdsForPlaylist } from '../util/useRundownAndShowStyleIdsForPlaylist'

export function useRundownViewSubscriptions(playlistId: RundownPlaylistId): boolean {
	const requiredSubsReady: boolean[] = []
	const auxSubsReady: boolean[] = []
	requiredSubsReady.push(useSubscriptionIfEnabled(CorelibPubSub.rundownPlaylists, true, [playlistId], null))
	requiredSubsReady.push(useSubscriptionIfEnabled(CorelibPubSub.rundownsInPlaylists, true, [playlistId]))

	const playlistStudioId = useTracker(() => {
		const playlist = RundownPlaylists.findOne(playlistId, {
			fields: {
				_id: 1,
				studioId: 1,
			},
		}) as Pick<DBRundownPlaylist, '_id' | 'studioId'> | undefined

		return playlist?.studioId
	}, [playlistId])
	// Load only when the studio is known
	requiredSubsReady.push(
		useSubscriptionIfEnabled(
			MeteorPubSub.uiStudio,
			!!playlistStudioId,
			playlistStudioId ?? protectString<StudioId>('')
		)
	)
	auxSubsReady.push(
		useSubscriptionIfEnabled(
			CorelibPubSub.buckets,
			!!playlistStudioId,
			playlistStudioId ?? protectString<StudioId>(''),
			null
		)
	)

	const playlistActivationId = useTracker(() => {
		const playlist = RundownPlaylists.findOne(playlistId, {
			fields: {
				_id: 1,
				activationId: 1,
			},
		}) as Pick<DBRundownPlaylist, '_id' | 'activationId'> | undefined

		return playlist?.activationId
	}, [playlistId])

	const { rundownIds, showStyleBaseIds, showStyleVariantIds } = useRundownAndShowStyleIdsForPlaylist(playlistId)

	requiredSubsReady.push(
		useSubscriptions(
			MeteorPubSub.uiShowStyleBase,
			showStyleBaseIds.map((id) => [id])
		)
	)
	requiredSubsReady.push(
		useSubscriptionIfEnabledReadyOnce(
			CorelibPubSub.showStyleVariants,
			showStyleVariantIds.length > 0,
			null,
			showStyleVariantIds
		)
	)
	auxSubsReady.push(
		useSubscriptionIfEnabled(MeteorPubSub.rundownLayouts, showStyleBaseIds.length > 0, showStyleBaseIds)
	)

	auxSubsReady.push(useSubscriptionIfEnabled(CorelibPubSub.segments, rundownIds.length > 0, rundownIds, {}))
	auxSubsReady.push(useSubscriptionIfEnabled(CorelibPubSub.uiAdLibPieces, rundownIds.length > 0, rundownIds))
	auxSubsReady.push(
		useSubscriptionIfEnabled(CorelibPubSub.uiRundownBaselineAdLibPieces, rundownIds.length > 0, rundownIds)
	)
	auxSubsReady.push(useSubscriptionIfEnabled(CorelibPubSub.uiAdLibActions, rundownIds.length > 0, rundownIds))
	auxSubsReady.push(
		useSubscriptionIfEnabled(CorelibPubSub.uiRundownBaselineAdLibActions, rundownIds.length > 0, rundownIds)
	)
	auxSubsReady.push(useSubscriptionIfEnabled(CorelibPubSub.uiParts, rundownIds.length > 0, playlistId))
	auxSubsReady.push(
		useSubscriptionIfEnabled(CorelibPubSub.uiPartInstances, !!playlistActivationId, playlistActivationId ?? null)
	)

	// Load once the playlist is confirmed to exist
	auxSubsReady.push(useSubscriptionIfEnabled(MeteorPubSub.uiSegmentPartNotes, !!playlistStudioId, playlistId))
	auxSubsReady.push(useSubscriptionIfEnabled(CorelibPubSub.uiPieceContentStatuses, !!playlistStudioId, playlistId))
	auxSubsReady.push(useSubscriptionIfEnabled(CorelibPubSub.playlistTimingState, !!playlistStudioId, playlistId))

	useTracker(() => {
		const playlist = RundownPlaylists.findOne(playlistId, {
			fields: {
				activationId: 1,
				currentPartInfo: 1,
				nextPartInfo: 1,
				previousPartsInfo: 1,
			},
		}) as
			| Pick<DBRundownPlaylist, '_id' | 'activationId' | 'currentPartInfo' | 'nextPartInfo' | 'previousPartsInfo'>
			| undefined
		if (playlist) {
			const rundownIds = RundownPlaylistCollectionUtil.getRundownUnorderedIDs(playlist)
			// Use meteorSubscribe so that this subscription doesn't mess with this.subscriptionsReady()
			// it's run in useTracker, so the subscription will be stopped along with the autorun,
			// so we don't have to manually clean up after ourselves.
			meteorSubscribe(
				CorelibPubSub.uiPieceInstances,
				rundownIds,
				[
					playlist.currentPartInfo?.partInstanceId,
					playlist.nextPartInfo?.partInstanceId,
					playlist.previousPartsInfo?.[0]?.partInstanceId,
				].filter((p): p is PartInstanceId => p !== null && p !== undefined),
				playlist.activationId ?? null,
				{}
			)
		}
	}, [playlistId])

	auxSubsReady.push(
		useSubscriptionIfEnabled(
			CorelibPubSub.notificationsForRundownPlaylist,
			!!playlistId && !!playlistStudioId,
			playlistStudioId || protectString<StudioId>(''),
			playlistId
		)
	)

	useTracker(() => {
		const rundowns = Rundowns.find(
			{ playlistId },
			{
				fields: {
					_id: 1,
					studioId: 1,
				},
			}
		).fetch() as Pick<DBRundown, '_id' | 'studioId'>[]

		for (const rundown of rundowns) {
			meteorSubscribe(CorelibPubSub.notificationsForRundown, rundown.studioId, rundown._id)
		}
	}, [playlistId])

	return requiredSubsReady.findIndex((ready) => !ready) === -1
}
