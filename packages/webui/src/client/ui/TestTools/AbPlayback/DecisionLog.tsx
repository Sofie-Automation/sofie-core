import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { AbResolverDecision, SessionRequest } from '@sofie-automation/corelib/dist/dataModel/AbPlaybackDebug'
import { KeyValue, ListHeader, PlayerBadge, SessionIdLink, Tag, shortId } from './common.js'

const DECISION_STEP_CLASSES: Partial<Record<AbResolverDecision['step'], string>> = {
	failed: 'testtools-ab-tag--critical',
	evicted: 'testtools-ab-tag--warning',
	clearedStale: 'testtools-ab-tag--warning',
	droppedUnknownPlayer: 'testtools-ab-tag--warning',
	lookaheadUnassigned: 'testtools-ab-tag--warning',
}

export function DecisionLog({
	decisions,
	requests,
	selectedSessionId,
	setSelectedSessionId,
}: Readonly<{
	decisions: AbResolverDecision[]
	requests: SessionRequest[]
	selectedSessionId: string | null
	setSelectedSessionId: (id: string | null) => void
}>): JSX.Element {
	const { t } = useTranslation()

	const sessionNames = useMemo(() => new Map(requests.map((request) => [request.id, request.name])), [requests])

	const filteredDecisions = decisions
		.map((decision, index) => ({ decision, index }))
		.filter(
			({ decision }) =>
				!selectedSessionId || decision.sessionId === selectedSessionId || decision.causedBy === selectedSessionId
		)

	return (
		<div>
			{selectedSessionId ? (
				<p>
					{t('Showing decisions for session')} <code>{selectedSessionId}</code>{' '}
					<button type="button" className="btn btn-link btn-sm" onClick={() => setSelectedSessionId(null)}>
						{t('Show all')}
					</button>
				</p>
			) : null}
			{filteredDecisions.length === 0 ? (
				<p>{t('No decisions')}</p>
			) : (
				<ul className="testtools-ab-list testtools-ab-list--decisions">
					<ListHeader columns={['#', t('Step'), t('Session'), t('Player')]} />
					{filteredDecisions.map(({ decision, index }) => (
						<li key={index}>
							<div className="testtools-ab-cell testtools-ab-cell--index">{index + 1}</div>
							<div className="testtools-ab-cell">
								<Tag className={DECISION_STEP_CLASSES[decision.step]}>{decision.step}</Tag>
							</div>
							<div className="testtools-ab-cell">
								<div className="testtools-ab-line">
									{decision.sessionId ? (
										<strong>{sessionNames.get(decision.sessionId) ?? shortId(decision.sessionId)}</strong>
									) : null}
									{decision.rule ? <Tag title={t('Rule')}>{decision.rule}</Tag> : null}
								</div>
								<div className="testtools-ab-line testtools-ab-line--meta">
									<span>{decision.message}</span>
									{decision.causedBy ? (
										<KeyValue label={t('Caused by')}>
											{sessionNames.get(decision.causedBy)}{' '}
											<SessionIdLink
												sessionId={decision.causedBy}
												selectedSessionId={selectedSessionId}
												setSelectedSessionId={setSelectedSessionId}
											/>
										</KeyValue>
									) : null}
									{decision.sessionId ? (
										<KeyValue label={t('Session')}>
											<SessionIdLink
												sessionId={decision.sessionId}
												selectedSessionId={selectedSessionId}
												setSelectedSessionId={setSelectedSessionId}
											/>
										</KeyValue>
									) : null}
								</div>
							</div>
							<div className="testtools-ab-cell testtools-ab-cell--end">
								{decision.playerId !== undefined ? <PlayerBadge playerId={decision.playerId} /> : null}
							</div>

							{decision.availability ? (
								<details className="testtools-ab-details">
									<summary>{t('Player availability at this point')}</summary>
									<ul className="testtools-ab-sublist testtools-ab-sublist--availability">
										<ListHeader columns={[t('Player'), t('Ends before'), t('Clashes'), t('Starts after')]} />
										{decision.availability.map((slot) => (
											<li key={String(slot.playerId)}>
												<div className="testtools-ab-cell">
													<PlayerBadge playerId={slot.playerId} />
												</div>
												<div className="testtools-ab-cell">
													{slot.before ? (sessionNames.get(slot.before) ?? slot.before) : '-'}
												</div>
												<div className="testtools-ab-cell">
													{slot.clashes.length ? slot.clashes.map((id) => sessionNames.get(id) ?? id).join(', ') : '-'}
												</div>
												<div className="testtools-ab-cell">
													{slot.after ? (sessionNames.get(slot.after) ?? slot.after) : '-'}
												</div>
											</li>
										))}
									</ul>
								</details>
							) : null}
						</li>
					))}
				</ul>
			)}
		</div>
	)
}
