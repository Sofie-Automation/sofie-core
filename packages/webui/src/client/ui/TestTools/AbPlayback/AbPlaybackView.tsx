import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Row from 'react-bootstrap/Row'
import Col from 'react-bootstrap/Col'
import Form from 'react-bootstrap/Form'
import { deserializeTimelineBlob } from '@sofie-automation/corelib/dist/dataModel/Timeline'
import type { AbPlaybackPoolDebugInfo } from '@sofie-automation/corelib/dist/dataModel/AbPlaybackDebug'
import { MeteorPubSub } from '@sofie-automation/meteor-lib/dist/api/pubsub'
import { useSubscription, useTracker } from '../../../lib/ReactMeteorData/react-meteor-data.js'
import { AbPlaybackTimeline } from '../collections.js'
import { AbPlaybackPoolSessions } from './AbPlaybackPoolSessions.js'
import { AbPlaybackSummary } from './AbPlaybackSummary.js'
import { AbPlaybackTimelineObjects } from './AbPlaybackTimelineObjects.js'
import { AbPlaybackTrackedSessions } from './AbPlaybackTrackedSessions.js'

export function AbPlaybackView(): JSX.Element {
	const { t } = useTranslation()

	return (
		<div className="mx-5">
			<header className="my-2">
				<h1>{t('AB Playback')}</h1>
			</header>
			<div className="my-5">
				<ComponentAbPlayback />
			</div>
		</div>
	)
}

function isSessionInPool(pool: AbPlaybackPoolDebugInfo, sessionId: string): boolean {
	return (
		pool.requests.some((request) => request.id === sessionId) ||
		// Objects can have sessions which the resolver did not know about
		pool.objects.some((obj) => obj.sessionId === sessionId)
	)
}

function ComponentAbPlayback() {
	const { t } = useTranslation()

	useSubscription(MeteorPubSub.abPlaybackDebugForStudio)

	const tlComplete = useTracker(() => AbPlaybackTimeline.findOne(), [])

	const timelineObjects = useMemo(() => {
		try {
			return tlComplete ? deserializeTimelineBlob(tlComplete.timelineBlob) : []
		} catch (e) {
			console.error('Failed to deserialize timeline', e)
			return []
		}
	}, [tlComplete?.timelineHash])

	const debug = tlComplete?.abPlaybackDebug

	const poolNames = useMemo(() => Object.keys(debug?.pools ?? {}).sort(), [debug])
	const [selectedPoolName, setSelectedPoolName] = useState<string | null>(null)
	const poolName = selectedPoolName && poolNames.includes(selectedPoolName) ? selectedPoolName : poolNames[0]
	const pool = poolName ? debug?.pools[poolName] : undefined

	// Ignore the selection when it is not part of this pool, or is no longer on the timeline
	const [rawSelectedSessionId, setSelectedSessionId] = useState<string | null>(null)
	const selectedSessionId =
		rawSelectedSessionId && pool && isSessionInPool(pool, rawSelectedSessionId) ? rawSelectedSessionId : null

	if (!tlComplete) return <p>{t('No timeline found')}</p>

	if (!debug)
		return (
			<p>
				{t(
					'The current timeline has no AB playback information. Either there is no active playlist, the blueprint does not use AB playback, or the AB resolving failed (see the logs)'
				)}
			</p>
		)

	return (
		<div>
			<AbPlaybackSummary debug={debug} generated={tlComplete.generated} />

			<Row className="my-3">
				<Col xs={12} md={4}>
					<Form.Group>
						<Form.Label>{t('Pool')}</Form.Label>
						<Form.Select value={poolName ?? ''} onChange={(e) => setSelectedPoolName(e.target.value)}>
							{poolNames.map((name) => (
								<option key={name} value={name}>
									{name}
								</option>
							))}
						</Form.Select>
					</Form.Group>
				</Col>
			</Row>

			{pool && poolName ? (
				<>
					<AbPlaybackPoolSessions
						debug={debug}
						poolName={poolName}
						pool={pool}
						selectedSessionId={selectedSessionId}
						setSelectedSessionId={setSelectedSessionId}
					/>
					<AbPlaybackTimelineObjects
						poolName={poolName}
						pool={pool}
						timelineObjects={timelineObjects}
						selectedSessionId={selectedSessionId}
						setSelectedSessionId={setSelectedSessionId}
					/>
				</>
			) : (
				<p>{t('The blueprint did not define any AB pools')}</p>
			)}

			<AbPlaybackTrackedSessions debug={debug} />
		</div>
	)
}
