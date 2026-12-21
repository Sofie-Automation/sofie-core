import { NoteDisplayTarget, NoteSeverity } from '@sofie-automation/blueprints-integration'
import type { DBNotificationObj } from '@sofie-automation/corelib/dist/dataModel/Notifications'
import type { UISegmentNote } from '@sofie-automation/corelib/dist/dataModel/Notes'
import type { StudioId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { interpollateTranslation } from '@sofie-automation/corelib/dist/TranslatableMessage'
import {
	NotificationDisplayTarget,
	type NotificationObj,
	NotificationSeverity,
	type NotificationTargetPart,
	type NotificationTargetSegment,
	NotificationTargetType,
} from '@sofie-automation/live-status-gateway-api'
import { literal, unprotectString } from '@sofie-automation/server-core-integration'
import { toNotificationTarget } from './notificationTarget/toNotificationTarget.js'

export function toNotificationStatus(dbNotification: DBNotificationObj): NotificationObj | undefined {
	if (dbNotification.cleared) return undefined

	return literal<NotificationObj>({
		_id: unprotectString(dbNotification._id),
		severity: toNotificationSeverity(dbNotification.severity),
		message: interpollateTranslation(dbNotification.message.key, dbNotification.message.args),
		relatedTo: toNotificationTarget(dbNotification.relatedTo),
		display: (dbNotification.display ?? [NoteDisplayTarget.NotificationCenter]).map(toNotificationDisplayTarget),
		created: dbNotification.created,
		modified: dbNotification.modified,
	})
}

/**
 * Convert a resolved Segment note
 * @param firstSeen When the note was first seen, used as the timestamps for notes which don't have them
 */
export function toSegmentNoteNotificationStatus(
	segmentNote: UISegmentNote,
	studioId: StudioId,
	firstSeen: number
): NotificationObj {
	const { note } = segmentNote

	const relatedTo: NotificationTargetPart | NotificationTargetSegment = note.origin.partId
		? literal<NotificationTargetPart>({
				type: NotificationTargetType.PART,
				studioId: unprotectString(studioId),
				rundownId: unprotectString(segmentNote.rundownId),
				segmentId: unprotectString(segmentNote.segmentId),
				partId: unprotectString(note.origin.partId),
				partInstanceId: note.origin.partInstanceId ? unprotectString(note.origin.partInstanceId) : undefined,
			})
		: literal<NotificationTargetSegment>({
				type: NotificationTargetType.SEGMENT,
				studioId: unprotectString(studioId),
				rundownId: unprotectString(segmentNote.rundownId),
				segmentId: unprotectString(segmentNote.segmentId),
			})
	if (relatedTo.type === NotificationTargetType.PART && !relatedTo.partInstanceId) delete relatedTo.partInstanceId

	return literal<NotificationObj>({
		_id: unprotectString(segmentNote._id),
		severity: toNotificationSeverity(note.type),
		message: interpollateTranslation(note.message.key, note.message.args),
		relatedTo,
		display: note.display.map(toNotificationDisplayTarget),
		created: segmentNote.created ?? firstSeen,
		modified: segmentNote.modified ?? firstSeen,
	})
}

export function toNotificationSeverity(severity: NoteSeverity): NotificationSeverity {
	switch (severity) {
		case NoteSeverity.WARNING:
			return NotificationSeverity.WARNING
		case NoteSeverity.ERROR:
			return NotificationSeverity.ERROR
		case NoteSeverity.INFO:
			return NotificationSeverity.INFO
	}
}

function toNotificationDisplayTarget(display: NoteDisplayTarget): NotificationDisplayTarget {
	switch (display) {
		case NoteDisplayTarget.NotificationCenter:
			return NotificationDisplayTarget.NOTIFICATION_CENTER
		case NoteDisplayTarget.SegmentHeader:
			return NotificationDisplayTarget.SEGMENT_HEADER
	}
}
