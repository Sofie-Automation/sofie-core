import { NoteSeverity } from '@sofie-automation/blueprints-integration'
import { CriticalIconSmall, WarningIconSmall } from '../../lib/ui/icons/notifications.js'
import type { SegmentId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import { useTranslation } from 'react-i18next'
import type { DBNotificationContent } from '@sofie-automation/corelib/dist/dataModel/Notifications'
import { PieceStatusCode } from '@sofie-automation/corelib/dist/dataModel/Piece'
import type { UIPieceContentStatus } from '@sofie-automation/corelib/dist/dataModel/PieceContentStatus'
import { assertNever, literal } from '@sofie-automation/corelib/dist/lib'
import type { MongoFieldSpecifierOnes } from '@sofie-automation/corelib/dist/mongo'
import type { UISegmentNote } from '@sofie-automation/corelib/dist/dataModel/Notes'
import type { PartInstance } from '@sofie-automation/corelib/dist/dataModel/PartInstance'
import { Notifications } from '../../collections/index.js'
import { getIgnorePieceContentStatus } from '../../lib/localStorage.js'
import { UISegmentNotes, UIPieceContentStatuses, UIPartInstances } from '../Collections.js'
import { useTracker } from '../../lib/ReactMeteorData/ReactMeteorData.js'

export interface SegmentHeaderNotesProps {
	/** Override the classname of the root div */
	classname?: string
	segmentId: SegmentId
	onHeaderNoteClick?: (segmentId: SegmentId, level: NoteSeverity) => void
}
interface SegmentNoteCounts {
	criticalNotes: number
	warningNotes: number
}

export function SegmentHeaderNotes({ classname, segmentId, onHeaderNoteClick }: SegmentHeaderNotesProps): JSX.Element {
	const { t } = useTranslation()

	const { criticalNotes, warningNotes } = useTracker<SegmentNoteCounts>(
		() => getReactivePieceNoteCountsForSegment(segmentId),
		[segmentId],
		{ criticalNotes: 0, warningNotes: 0 }
	)

	return (
		<>
			{(criticalNotes > 0 || warningNotes > 0) && (
				<div className={classname ?? 'segment-timeline__title__notes'}>
					{criticalNotes > 0 && (
						<div
							className="segment-timeline__title__notes__note segment-timeline__title__notes__note--critical"
							onClick={() => onHeaderNoteClick?.(segmentId, NoteSeverity.ERROR)}
							aria-label={t('Critical problems')}
						>
							<CriticalIconSmall />
							<div className="segment-timeline__title__notes__count">{criticalNotes}</div>
						</div>
					)}
					{warningNotes > 0 && (
						<div
							className="segment-timeline__title__notes__note segment-timeline__title__notes__note--warning"
							onClick={() => onHeaderNoteClick?.(segmentId, NoteSeverity.WARNING)}
							aria-label={t('Warnings')}
						>
							<WarningIconSmall />
							<div className="segment-timeline__title__notes__count">{warningNotes}</div>
						</div>
					)}
				</div>
			)}
		</>
	)
}

function getReactivePieceNoteCountsForSegment(segmentId: SegmentId): SegmentNoteCounts {
	const segmentNoteCounts: SegmentNoteCounts = {
		criticalNotes: 0,
		warningNotes: 0,
	}

	const rawNotes = UISegmentNotes.find({ segmentId }, { fields: { note: 1 } }).fetch() as Pick<UISegmentNote, 'note'>[]
	for (const note of rawNotes) {
		switch (note.note.type) {
			case NoteSeverity.ERROR:
				segmentNoteCounts.criticalNotes++
				break
			case NoteSeverity.WARNING:
				segmentNoteCounts.warningNotes++
				break
			case NoteSeverity.INFO:
				// Ignore
				break
			default:
				assertNever(note.note.type)
		}
	}

	const mediaObjectStatuses = UIPieceContentStatuses.find(
		{
			segmentId,
		},
		{
			fields: literal<MongoFieldSpecifierOnes<UIPieceContentStatus>>({
				_id: 1,
				// @ts-expect-error deep property
				'status.status': 1,
			}),
		}
	).fetch() as Array<Pick<UIPieceContentStatus, '_id'> & { status: Pick<UIPieceContentStatus['status'], 'status'> }>

	if (!getIgnorePieceContentStatus()) {
		for (const obj of mediaObjectStatuses) {
			switch (obj.status.status) {
				case PieceStatusCode.OK:
				case PieceStatusCode.SOURCE_NOT_READY:
				case PieceStatusCode.UNKNOWN:
					// Ignore
					break
				case PieceStatusCode.SOURCE_NOT_SET:
					segmentNoteCounts.criticalNotes++
					break
				case PieceStatusCode.SOURCE_HAS_ISSUES:
				case PieceStatusCode.SOURCE_BROKEN:
				case PieceStatusCode.SOURCE_MISSING:
				case PieceStatusCode.SOURCE_UNKNOWN_STATE:
					segmentNoteCounts.warningNotes++
					break
				default:
					assertNever(obj.status.status)
					segmentNoteCounts.warningNotes++
					break
			}
		}
	}

	// Find any relevant notifications
	const partInstancesForSegment = UIPartInstances.find(
		{ segmentId: segmentId, reset: { $ne: true } },
		{
			fields: {
				_id: 1,
			},
		}
	).fetch() as Array<Pick<PartInstance, '_id'>>
	const rawNotifications = Notifications.find(
		{
			cleared: { $ne: true },
			$or: [
				{ 'relatedTo.segmentId': segmentId },
				{
					'relatedTo.partInstanceId': { $in: partInstancesForSegment.map((p) => p._id) },
				},
			],
		},
		{
			fields: {
				severity: 1,
			},
		}
	).fetch() as Array<Pick<DBNotificationContent, 'severity'>>
	for (const notification of rawNotifications) {
		switch (notification.severity) {
			case NoteSeverity.ERROR:
				segmentNoteCounts.criticalNotes++
				break
			case NoteSeverity.WARNING:
				segmentNoteCounts.warningNotes++
				break
			case NoteSeverity.INFO:
				// Ignore
				break
			default:
				assertNever(notification.severity)
		}
	}

	return segmentNoteCounts
}
