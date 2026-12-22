import { useTranslation } from 'react-i18next'
import Row from 'react-bootstrap/Row'
import Col from 'react-bootstrap/Col'
import type { AbPlaybackDebugInfo } from '@sofie-automation/corelib/dist/dataModel/AbPlaybackDebug'
import type { ABSessionInfo } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { unprotectString } from '@sofie-automation/corelib/dist/protectedString'
import { KeyValue, Tag } from './common.js'

export function AbPlaybackTrackedSessions({ debug }: Readonly<{ debug: AbPlaybackDebugInfo }>): JSX.Element {
	const { t } = useTranslation()

	return (
		<div>
			<h2 className="my-3">{t('Tracked sessions')}</h2>
			<p>
				{t(
					'The sessions remembered between timeline generations, which let a piece keep the same session (and player) each time the timeline is regenerated. Previous is what was saved by the last generation and used as the input to this one. Current is what this generation saved for the next one; sessions which are no longer referenced are dropped.'
				)}
			</p>
			<Row>
				<Col xs={12} lg={6}>
					<h3 className="my-3">{t('Previous')}</h3>
					<TrackedSessionsList sessions={debug.previousTrackedSessions} />
				</Col>
				<Col xs={12} lg={6}>
					<h3 className="my-3">{t('Current')}</h3>
					<TrackedSessionsList sessions={debug.trackedSessions} />
				</Col>
			</Row>
		</div>
	)
}

function TrackedSessionsList({ sessions }: Readonly<{ sessions: ABSessionInfo[] }>) {
	const { t } = useTranslation()

	if (sessions.length === 0) return <p>{t('None')}</p>

	return (
		<ul className="testtools-ab-list testtools-ab-list--tracked">
			{sessions.map((session) => (
				<li key={session.id}>
					<div className="testtools-ab-cell">
						<strong>{session.name}</strong>
						<div className="testtools-ab-line testtools-ab-line--meta">
							<KeyValue label={t('Id')}>
								<code>{session.id}</code>
							</KeyValue>
							{session.lookaheadForPartId ? (
								<KeyValue label={t('Lookahead for Part')}>
									<code>{unprotectString(session.lookaheadForPartId)}</code>
								</KeyValue>
							) : null}
							{session.partInstanceIds?.length ? (
								<KeyValue label={t('PartInstances')}>
									<code>{session.partInstanceIds.map((id) => unprotectString(id)).join(', ')}</code>
								</KeyValue>
							) : null}
						</div>
					</div>
					<div className="testtools-ab-cell testtools-ab-cell--end">
						{session.isUniqueName ? <Tag>{t('globally unique')}</Tag> : null}
						{session.lookaheadForPartId ? <Tag>{t('lookahead')}</Tag> : null}
						{session.infiniteInstanceId ? (
							<Tag title={unprotectString(session.infiniteInstanceId)}>{t('infinite')}</Tag>
						) : null}
					</div>
				</li>
			))}
		</ul>
	)
}
