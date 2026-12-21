import { useTranslation } from 'react-i18next'
import Classnames from 'classnames'
import { unprotectString } from '@sofie-automation/corelib/dist/protectedString'
import { KeyValue, ListHeader, PlayerBadge, RelativeTime, SessionIdLink, Tag, shortId } from './common.js'
import { SESSION_STATUS_LABELS, type SessionRow } from './sessionRows.js'

export function SessionsList({
	now,
	sessionRows,
	selectedSessionId,
	setSelectedSessionId,
}: Readonly<{
	now: number
	sessionRows: SessionRow[]
	selectedSessionId: string | null
	setSelectedSessionId: (id: string | null) => void
}>): JSX.Element {
	const { t } = useTranslation()

	if (sessionRows.length === 0) return <p>{t('No sessions')}</p>

	return (
		<ul className="testtools-ab-list testtools-ab-list--sessions">
			<ListHeader columns={[t('Status'), t('Session'), t('Time'), t('Player')]} />
			{sessionRows.map((row) => (
				<li
					key={row.request.id}
					className={Classnames({ 'testtools-ab-row--selected': row.request.id === selectedSessionId })}
				>
					<div className="testtools-ab-cell">
						<span className={`testtools-ab-badge testtools-ab-status--${row.status}`}>
							{SESSION_STATUS_LABELS[row.status]}
						</span>
					</div>
					<div className="testtools-ab-cell">
						<div className="testtools-ab-line">
							<strong>{row.request.name}</strong>
							{row.request.lookaheadRank !== undefined ? (
								<Tag>
									{t('lookahead')} #{row.request.lookaheadRank}
								</Tag>
							) : null}
							{row.request.optional ? <Tag>{t('optional')}</Tag> : null}
						</div>
						<div className="testtools-ab-line testtools-ab-line--meta">
							<KeyValue label={t('Session')}>
								<SessionIdLink
									sessionId={row.request.id}
									selectedSessionId={selectedSessionId}
									setSelectedSessionId={setSelectedSessionId}
								/>
							</KeyValue>
							{row.lookaheadObjectIds.length ? (
								<KeyValue label={t('Lookahead objects')}>
									<span title={row.lookaheadObjectIds.join('\n')}>{row.lookaheadObjectIds.length}</span>
								</KeyValue>
							) : null}
						</div>
					</div>
					<div className="testtools-ab-cell testtools-ab-cell--time">
						{row.request.lookaheadRank === undefined ? (
							<>
								<RelativeTime time={row.request.start} now={now} /> → <RelativeTime time={row.request.end} now={now} />
							</>
						) : (
							'-'
						)}
					</div>
					<div className="testtools-ab-cell testtools-ab-cell--end">
						{row.previous && row.previous.playerId !== row.request.playerId ? (
							<>
								<PlayerBadge playerId={row.previous.playerId} /> →{' '}
							</>
						) : null}
						<PlayerBadge playerId={row.request.playerId} />
					</div>

					{row.pieces.length ? (
						<ul className="testtools-ab-sublist testtools-ab-sublist--pieces">
							{row.pieces.map((piece) => (
								<li key={unprotectString(piece.pieceInstanceId)}>
									<div className="testtools-ab-cell">
										<span title={unprotectString(piece.pieceInstanceId)}>{piece.pieceName}</span>
										<div className="testtools-ab-line testtools-ab-line--meta">
											<KeyValue label={t('Layer')}>{piece.sourceLayerId}</KeyValue>
											<KeyValue label={t('PartInstance')}>
												<code title={unprotectString(piece.partInstanceId)}>
													{shortId(unprotectString(piece.partInstanceId))}
												</code>
											</KeyValue>
										</div>
									</div>
									<div className="testtools-ab-cell testtools-ab-cell--time">
										<RelativeTime time={piece.resolvedStart} now={now} /> →{' '}
										<RelativeTime time={piece.resolvedEnd} now={now} />
									</div>
									<div className="testtools-ab-cell testtools-ab-cell--end">
										{piece.optional ? <Tag>{t('optional')}</Tag> : null}
										<Tag title={t('How the session id was chosen')}>{piece.sessionReason}</Tag>
									</div>
								</li>
							))}
						</ul>
					) : null}
				</li>
			))}
		</ul>
	)
}
