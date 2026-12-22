import { useTranslation } from 'react-i18next'
import type {
	AbPlaybackDebugInfo,
	AbPlaybackPoolDebugInfo,
} from '@sofie-automation/corelib/dist/dataModel/AbPlaybackDebug'
import { AbPlayerLanes } from './AbPlayerLanes.js'
import { DecisionLog } from './DecisionLog.js'
import { SessionsList } from './SessionsList.js'
import { useSessionRows } from './sessionRows.js'

interface PoolSessionsProps {
	debug: AbPlaybackDebugInfo
	poolName: string
	pool: AbPlaybackPoolDebugInfo
	selectedSessionId: string | null
	setSelectedSessionId: (id: string | null) => void
}

export function AbPlaybackPoolSessions({
	debug,
	poolName,
	pool,
	selectedSessionId,
	setSelectedSessionId,
}: Readonly<PoolSessionsProps>): JSX.Element {
	const { t } = useTranslation()

	const sessionRows = useSessionRows(debug, poolName, pool)

	return (
		<div>
			<h2 className="my-3">{t('Sessions and players')}</h2>
			<AbPlayerLanes
				debug={debug}
				pool={pool}
				sessionRows={sessionRows}
				selectedSessionId={selectedSessionId}
				setSelectedSessionId={setSelectedSessionId}
			/>

			<h3 className="my-3">{t('Sessions')}</h3>
			<SessionsList
				now={debug.now}
				sessionRows={sessionRows}
				selectedSessionId={selectedSessionId}
				setSelectedSessionId={setSelectedSessionId}
			/>

			<h3 className="my-3">{t('Resolver decisions')}</h3>
			<DecisionLog
				decisions={pool.result.decisions}
				requests={pool.requests}
				selectedSessionId={selectedSessionId}
				setSelectedSessionId={setSelectedSessionId}
			/>
		</div>
	)
}
