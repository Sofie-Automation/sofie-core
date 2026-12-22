import type * as React from 'react'
import { useTranslation } from 'react-i18next'
import Classnames from 'classnames'
import type { AbPlayerId } from '@sofie-automation/blueprints-integration'

export const LOOKAHEAD_START = Number.MAX_SAFE_INTEGER

export function formatRelativeTime(time: number | undefined, now: number): string {
	if (time === undefined) return '∞'
	if (time === LOOKAHEAD_START) return 'lookahead'

	const seconds = (Math.abs(time - now) / 1000).toFixed(2)
	// Avoid showing a sign when it rounds to zero
	if (Number(seconds) === 0) return '0.00s'
	return `${time < now ? '-' : '+'}${seconds}s`
}

function formatAbsoluteTime(time: number | undefined): string | undefined {
	if (time === undefined || time === LOOKAHEAD_START) return undefined
	return new Date(time).toISOString()
}

export function RelativeTime({ time, now }: Readonly<{ time: number | undefined; now: number }>): JSX.Element {
	return <span title={formatAbsoluteTime(time)}>{formatRelativeTime(time, now)}</span>
}

export function shortId(id: string | undefined): string {
	if (!id) return '-'
	return id.length > 12 ? `${id.slice(0, 10)}…` : id
}

export function SessionIdLink({
	sessionId,
	selectedSessionId,
	setSelectedSessionId,
}: Readonly<{
	sessionId: string | undefined
	selectedSessionId: string | null
	setSelectedSessionId: (id: string | null) => void
}>): JSX.Element {
	if (!sessionId) return <span>-</span>

	return (
		<button
			type="button"
			className={Classnames('testtools-ab-session-link', {
				'testtools-ab-session-link--selected': sessionId === selectedSessionId,
			})}
			title={sessionId}
			onClick={() => setSelectedSessionId(sessionId === selectedSessionId ? null : sessionId)}
		>
			{shortId(sessionId)}
		</button>
	)
}

export function Tag({
	children,
	title,
	className,
}: Readonly<{ children: React.ReactNode; title?: string; className?: string }>): JSX.Element {
	return (
		<span className={Classnames('testtools-ab-tag', className)} title={title}>
			{children}
		</span>
	)
}

export function KeyValue({ label, children }: Readonly<{ label: string; children: React.ReactNode }>): JSX.Element {
	return (
		<span className="testtools-ab-kv">
			<span className="testtools-ab-kv__label">{label}</span>
			{children}
		</span>
	)
}

export function PlayerBadge({ playerId }: Readonly<{ playerId: AbPlayerId | undefined }>): JSX.Element {
	const { t } = useTranslation()

	if (playerId === undefined)
		return <span className="testtools-ab-player testtools-ab-player--none">{t('no player')}</span>
	return <span className="testtools-ab-player">{String(playerId)}</span>
}

export function ListHeader({ columns }: Readonly<{ columns: string[] }>): JSX.Element {
	return (
		<li className="testtools-ab-list__header" aria-hidden="true">
			{columns.map((column, i) => (
				<span key={i}>{column}</span>
			))}
		</li>
	)
}
