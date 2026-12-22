import type { TSR, OnGenerateTimelineObj, Time } from '@sofie-automation/blueprints-integration'
import {
	type TimelineObjGeneric,
	TimelineObjType,
	type TimelineEnableExt,
} from '@sofie-automation/shared-lib/dist/core/model/Timeline'
import type { SetRequired } from 'type-fest'
import type { PartInstanceId, PieceInstanceInfiniteId, BlueprintId, StudioId } from './Ids.js'
import type { AbPlaybackDebugInfo } from './AbPlaybackDebug.js'

export {
	deserializeTimelineBlob,
	serializeTimelineBlob,
	type RoutedTimeline,
} from '@sofie-automation/shared-lib/dist/core/model/Timeline'
import type { TimelineHash, TimelineBlob } from '@sofie-automation/shared-lib/dist/core/model/Ids'
export { type TimelineHash, type TimelineBlob }
import type {
	PartPlaybackCallbackData,
	PiecePlaybackCallbackData,
	PlayoutChangedType,
	TriggerRegenerationCallbackData,
} from '@sofie-automation/shared-lib/dist/peripheralDevice/peripheralDeviceAPI'
export { type PartPlaybackCallbackData, type PiecePlaybackCallbackData }

export { type TimelineObjGeneric, TimelineObjType, type TimelineEnableExt }

export enum TimelineContentTypeOther {
	NOTHING = 'nothing',
	GROUP = 'group',
}

export interface OnGenerateTimelineObjExt<TMetadata = unknown, TKeyframeMetadata = unknown> extends SetRequired<
	OnGenerateTimelineObj<TSR.TSRTimelineContent, TMetadata, TKeyframeMetadata>,
	'metaData'
> {
	/** The id of the partInstance this object belongs to */
	partInstanceId: PartInstanceId | null
	/** If this is from an infinite piece, the id of the infinite instance */
	infinitePieceInstanceId?: PieceInstanceInfiniteId
}

export interface TimelineObjRundown extends TimelineObjGeneric {
	objectType: TimelineObjType.RUNDOWN
}
export interface TimelineObjGroup extends Omit<TimelineObjGeneric, 'content'> {
	enable: TimelineEnableExt
	content: {
		type: TimelineContentTypeOther.GROUP
	}
	children: TimelineObjGeneric[]
	isGroup: true
}
export type TimelineObjGroupRundown = TimelineObjGroup & Omit<TimelineObjRundown, 'enable'>

export type TimelineObjGroupPart = TimelineObjGroupRundown

export interface TimelineObjPartAbstract extends TimelineObjRundown {
	// used for sending callbacks
	content: {
		deviceType: TSR.DeviceType.ABSTRACT
		type: 'callback'
		callBack: PlayoutChangedType.PART_PLAYBACK_STARTED
		callBackStopped: PlayoutChangedType.PART_PLAYBACK_STOPPED
		callBackData: PartPlaybackCallbackData
	}
}
export interface TimelineObjPieceAbstract extends Omit<TimelineObjRundown, 'enable'> {
	enable: TimelineEnableExt

	// used for sending callbacks
	content: {
		deviceType: TSR.DeviceType.ABSTRACT
		type: 'callback'
		callBack: PlayoutChangedType.PIECE_PLAYBACK_STARTED
		callBackStopped: PlayoutChangedType.PIECE_PLAYBACK_STOPPED
		callBackData: PiecePlaybackCallbackData
	}
}

export interface TimelineObjRegenerateTrigger extends TimelineObjRundown {
	// used for sending callbacks
	content: {
		deviceType: TSR.DeviceType.ABSTRACT
		type: 'callback'
		callBack: PlayoutChangedType.TRIGGER_REGENERATION
		callBackData: TriggerRegenerationCallbackData
	}
}

export function updateLookaheadLayer(obj: TimelineObjRundown): void {
	// Set lookaheadForLayer to reference the original layer:
	obj.lookaheadForLayer = obj.layer
	obj.layer += '_lookahead'
}

/** Version numbers of sofie at the time the timeline was generated */
export interface TimelineCompleteGenerationVersions {
	core: string
	blueprintId: BlueprintId | undefined
	/**
	 * Blueprint code hash (`Blueprint.blueprintHash`) used when generating this timeline.
	 * Field name is historical; value is not the semver blueprintVersion.
	 */
	blueprintVersion: string
	studio: string
}

export interface TimelineComplete {
	/** The id of the timeline. Since there is one (1) timeline in a studio, we can use that id here. */
	_id: StudioId
	/**
	 * The TimelineHash is a random string, which is modified whenever the timeline has changed.
	 * It is used in the playout-gateway to be able to report back resolve-times
	 */
	timelineHash: TimelineHash
	/** Timestamp when the timeline is generated */
	generated: Time
	/** serialized JSON Array containing all timeline-objects.  */
	timelineBlob: TimelineBlob
	/** Version numbers of sofie at the time the timeline was generated */
	generationVersions: TimelineCompleteGenerationVersions

	/**
	 * A special regenerate object can be on the timeline to trigger a regeneration at a certain point
	 * It uses this token to verify that the regeneration request is valid
	 */
	regenerateTimelineToken: string | undefined

	/**
	 * Debug information about the AB playback resolving that was performed when generating this timeline
	 * This is intended for use by the TestTools only, and is not sent to the playout-gateway
	 */
	abPlaybackDebug: AbPlaybackDebugInfo | undefined
}
