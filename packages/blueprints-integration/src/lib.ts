import type { PeripheralDeviceId } from '@sofie-automation/shared-lib/dist/core/model/Ids'
import type { SubdeviceAction } from '@sofie-automation/shared-lib/dist/core/deviceConfigManifest'
import type { TSR } from './timeline.js'
import type { ITranslatableMessage } from './translations.js'

export type Omit<T, K extends keyof T> = Pick<T, Exclude<keyof T, K>>

export interface ObjId {
	_id: string
}
export type OmitId<T> = Omit<T & ObjId, '_id'>

export enum NoteSeverity {
	WARNING = 1,
	ERROR = 2,
	INFO = 3,
}

/** Where a note should be displayed to the user */
export enum NoteDisplayTarget {
	/** Shown in the Notification Center (the default) */
	NotificationCenter = 'notificationCenter',
	/** Shown in the header of the Segment the note belongs to */
	SegmentHeader = 'segmentHeader',
}

export interface IBlueprintNote {
	/**
	 * Identifier of this note, unique within the Segment. This should be set, unless the note is not expected to change.
	 * A note with the same localId replaces this one: playout replaces ingest, otherwise the later note replaces the earlier one.
	 * It must not be empty, or start with `auto:`, otherwise `notifyUserNote` throws.
	 * During playout, a note with a localId belongs to a PartInstance, and lasts until it is removed or the PartInstance is reset.
	 *
	 * When null, one is generated from the message, which only matches the same message on the same Part.
	 * During playout, the note is replaced by the notes from the next call of the same method
	 */
	localId: string | null
	severity: NoteSeverity
	message: ITranslatableMessage
	/** Where to display the note. Default: `[NoteDisplayTarget.NotificationCenter]` */
	display?: NoteDisplayTarget[]
}

export interface IBlueprintSegmentNote extends IBlueprintNote {
	/**
	 * The externalId of the Part this note belongs to.
	 * When absent, or not matching a Part produced by this `getSegment`, the note belongs to the Segment
	 */
	partExternalId?: string
}

export interface IBlueprintPlayoutDevice {
	deviceId: PeripheralDeviceId

	deviceType: TSR.DeviceType

	/** Available actions for the device */
	actions: SubdeviceAction[] | undefined
}
