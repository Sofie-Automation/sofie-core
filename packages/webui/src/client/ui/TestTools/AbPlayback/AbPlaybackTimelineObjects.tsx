import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Classnames from 'classnames'
import Row from 'react-bootstrap/Row'
import Col from 'react-bootstrap/Col'
import Form from 'react-bootstrap/Form'
import type { TimelineObjGeneric } from '@sofie-automation/corelib/dist/dataModel/Timeline'
import type {
	AbPlaybackDebugObject,
	AbPlaybackPoolDebugInfo,
} from '@sofie-automation/corelib/dist/dataModel/AbPlaybackDebug'
import type { TimelineObjectAbSessionInfo } from '@sofie-automation/shared-lib/dist/core/model/Timeline'
import { FilterInput, type FilterInputValue, matchesFilter } from '../FilterInput.js'
import { KeyValue, ListHeader, PlayerBadge, SessionIdLink, Tag } from './common.js'

interface TimelineObjectRow {
	key: string
	objectId: string
	/** The object on the final timeline, if it exists */
	finalObject: TimelineObjGeneric | undefined
	/** The session as defined on the object */
	rawSession: TimelineObjectAbSessionInfo | undefined
	/** The details from the ab resolving */
	debugObject: AbPlaybackDebugObject | undefined
}

function getObjectSessionKey(objectId: string, sessionName: string): string {
	return JSON.stringify([objectId, sessionName])
}

function hasAbKeyframes(obj: TimelineObjGeneric, poolName: string): boolean {
	return !!obj.keyframes?.some((kf) => kf.abSession?.poolName === poolName)
}

export function AbPlaybackTimelineObjects({
	poolName,
	pool,
	timelineObjects,
	selectedSessionId,
	setSelectedSessionId,
}: Readonly<{
	poolName: string
	pool: AbPlaybackPoolDebugInfo
	timelineObjects: TimelineObjGeneric[]
	selectedSessionId: string | null
	setSelectedSessionId: (id: string | null) => void
}>): JSX.Element {
	const { t } = useTranslation()

	const [filter, setFilter] = useState<FilterInputValue>(undefined)
	const [onlySelected, setOnlySelected] = useState(false)

	const rows = useMemo(() => {
		const rows: TimelineObjectRow[] = []

		const finalObjects = new Map(timelineObjects.map((obj) => [obj.id, obj]))
		const seenObjectIds = new Set<string>()
		const seenObjectSessions = new Set<string>()

		for (const debugObject of pool.objects) {
			const key = getObjectSessionKey(debugObject.objectId, debugObject.sessionName)
			seenObjectIds.add(debugObject.objectId)
			seenObjectSessions.add(key)

			rows.push({
				key,
				objectId: debugObject.objectId,
				finalObject: finalObjects.get(debugObject.objectId),
				rawSession: finalObjects
					.get(debugObject.objectId)
					?.abSessions?.find((s) => s.poolName === poolName && s.sessionName === debugObject.sessionName),
				debugObject,
			})
		}

		// Find any sessions on the timeline which the ab resolver didn't see. onTimelineGenerate can add these to existing objects
		for (const obj of timelineObjects) {
			const sessions = obj.abSessions?.filter((s) => s.poolName === poolName) ?? []
			for (const session of sessions) {
				const key = getObjectSessionKey(obj.id, session.sessionName)
				if (seenObjectSessions.has(key)) continue

				rows.push({
					key,
					objectId: obj.id,
					finalObject: obj,
					rawSession: session,
					debugObject: undefined,
				})
			}

			if (!sessions.length && !seenObjectIds.has(obj.id) && hasAbKeyframes(obj, poolName)) {
				rows.push({
					key: obj.id,
					objectId: obj.id,
					finalObject: obj,
					rawSession: undefined,
					debugObject: undefined,
				})
			}
		}

		return rows.sort((a, b) => a.objectId.localeCompare(b.objectId))
	}, [timelineObjects, pool, poolName])

	const filteredRows = rows.filter((row) => {
		if (onlySelected && selectedSessionId && row.debugObject?.sessionId !== selectedSessionId) return false
		if (!filter) return true
		return (
			matchesFilter(row.objectId, filter) ||
			matchesFilter(String(row.finalObject?.layer ?? row.debugObject?.layerAfter ?? ''), filter)
		)
	})

	return (
		<div>
			<h2 className="my-3">{t('Timeline objects')}</h2>
			<Row className="mb-3">
				<Col xs={12} md={6}>
					{t('Filter (id or layer)')}: <FilterInput filterChanged={setFilter} />
				</Col>
				<Col xs={12} md={6} className="d-flex align-items-end">
					<Form.Check
						type="checkbox"
						id="testtools-ab-only-selected"
						label={t('Only show the selected session')}
						checked={onlySelected}
						onChange={(e) => setOnlySelected(e.target.checked)}
					/>
				</Col>
			</Row>

			{filteredRows.length === 0 ? (
				<p>{t('No timeline objects with AB sessions for this pool')}</p>
			) : (
				<ul className="testtools-ab-list testtools-ab-list--objects">
					<ListHeader columns={[t('Outcome'), t('Timeline object'), t('Player')]} />
					{filteredRows.map((row) => (
						<TimelineObjectListItem
							key={row.key}
							row={row}
							poolName={poolName}
							selectedSessionId={selectedSessionId}
							setSelectedSessionId={setSelectedSessionId}
						/>
					))}
				</ul>
			)}
		</div>
	)
}

const OBJECT_OUTCOMES: Record<AbPlaybackDebugObject['outcome'], { label: string; description: string }> = {
	applied: { label: 'Applied', description: 'The object was updated to the assigned player' },
	failed: { label: '⚠ Not changed', description: 'No layer rule, keyframe or customApplyToObject changed the object' },
	noPlayer: { label: 'No player', description: 'The session was not assigned a player' },
	unexpected: {
		label: '⚠ Unknown session',
		description: 'The session was not known to the resolver, so the previous assignment was reused (if any)',
	},
	noSession: { label: '⚠ No session', description: 'No session could be determined for the object' },
	noPieceInstance: { label: 'Ignored', description: 'The object has no pieceInstanceId, so is ignored' },
}

function TimelineObjectListItem({
	row,
	poolName,
	selectedSessionId,
	setSelectedSessionId,
}: Readonly<{
	row: TimelineObjectRow
	poolName: string
	selectedSessionId: string | null
	setSelectedSessionId: (id: string | null) => void
}>) {
	const { t } = useTranslation()

	const { finalObject, debugObject, rawSession } = row

	const abKeyframes = finalObject?.keyframes?.filter((kf) => kf.abSession?.poolName === poolName) ?? []
	const finalLayer = finalObject ? String(finalObject.layer) : undefined

	const outcomes: Array<{ label: string; description: string; className: string }> = []
	if (debugObject) {
		outcomes.push({
			...OBJECT_OUTCOMES[debugObject.outcome],
			className:
				debugObject.outcome === 'applied'
					? 'testtools-ab-tag--good'
					: debugObject.outcome === 'noPieceInstance' ||
						  // It is normal for there to be more lookahead than there are players
						  (debugObject.outcome === 'noPlayer' && debugObject.isLookahead)
						? ''
						: 'testtools-ab-tag--warning',
		})
	} else {
		outcomes.push({
			label: t('⚠ Not seen by AB'),
			description: t('The AB resolver did not see this session, it was probably added by onTimelineGenerate'),
			className: 'testtools-ab-tag--warning',
		})
	}
	if (!finalObject) {
		outcomes.push({
			label: t('⚠ Removed'),
			description: t('The object is not on the final timeline, it was probably removed by onTimelineGenerate'),
			className: 'testtools-ab-tag--warning',
		})
	}

	const sessionName = rawSession?.sessionName ?? debugObject?.sessionName
	const isGloballyUnique = rawSession?.sessionNameIsGloballyUnique ?? debugObject?.sessionNameIsGloballyUnique
	const isLookahead = debugObject?.isLookahead ?? finalObject?.isLookahead

	return (
		<li
			className={Classnames({
				'testtools-ab-row--selected': !!debugObject?.sessionId && debugObject.sessionId === selectedSessionId,
			})}
		>
			<div className="testtools-ab-cell testtools-ab-cell--stack">
				{outcomes.map((outcome) => (
					<Tag key={outcome.label} className={outcome.className} title={outcome.description}>
						{outcome.label}
					</Tag>
				))}
			</div>
			<div className="testtools-ab-cell">
				<div className="testtools-ab-line">
					<code className="testtools-ab-object-id">{row.objectId}</code>
					{isLookahead ? <Tag>{t('lookahead')}</Tag> : null}
				</div>
				<div className="testtools-ab-line testtools-ab-line--meta">
					<KeyValue label={t('Layer')}>
						{debugObject && debugObject.layerBefore !== debugObject.layerAfter ? (
							<>
								{debugObject.layerBefore} → <strong>{debugObject.layerAfter}</strong>
							</>
						) : (
							(debugObject?.layerBefore ?? finalLayer ?? '-')
						)}
						{finalLayer !== undefined && debugObject && finalLayer !== debugObject.layerAfter ? (
							<>
								{' '}
								→ {finalLayer} <small>({t('final')})</small>
							</>
						) : null}
					</KeyValue>
					<KeyValue label={t('Session')}>
						{sessionName ?? '-'}
						{debugObject?.sessionId ? (
							<>
								{' → '}
								<SessionIdLink
									sessionId={debugObject.sessionId}
									selectedSessionId={selectedSessionId}
									setSelectedSessionId={setSelectedSessionId}
								/>
							</>
						) : null}
					</KeyValue>
					{isGloballyUnique ? <Tag>{t('globally unique')}</Tag> : null}
					{debugObject?.sessionReason ? (
						<Tag title={t('How the session id was chosen')}>{debugObject.sessionReason}</Tag>
					) : null}
					{abKeyframes.length ? (
						<KeyValue label={t('Keyframes')}>
							{abKeyframes
								.map((kf) => `${kf.id} (${kf.abSession?.playerId}${kf.disabled ? ', disabled' : ''})`)
								.join(', ')}
						</KeyValue>
					) : null}
				</div>
			</div>
			<div className="testtools-ab-cell testtools-ab-cell--end">
				{debugObject ? <PlayerBadge playerId={debugObject.playerId} /> : null}
			</div>
		</li>
	)
}
