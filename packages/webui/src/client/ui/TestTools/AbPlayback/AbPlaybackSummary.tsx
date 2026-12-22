import { useTranslation } from 'react-i18next'
import type { AbPlaybackDebugInfo } from '@sofie-automation/corelib/dist/dataModel/AbPlaybackDebug'
import { formatRelativeTime } from './common.js'

export function AbPlaybackSummary({
	debug,
	generated,
}: Readonly<{ debug: AbPlaybackDebugInfo; generated: number }>): JSX.Element {
	const { t } = useTranslation()

	return (
		<div>
			{debug.error ? (
				<div className="testtools-ab-error">
					⚠{' '}
					{t(
						'An error was thrown after resolving AB playback, probably by onTimelineGenerate, so the sessions and assignments below were not saved'
					)}
					:<pre>{debug.error}</pre>
				</div>
			) : null}

			<dl className="testtools-ab-stats">
				<div>
					<dt>{t('Timeline generated')}</dt>
					<dd>{new Date(generated).toISOString()}</dd>
				</div>
				<div>
					<dt>{t('Resolver now')}</dt>
					<dd>{new Date(debug.now).toISOString()}</dd>
				</div>
				<div>
					<dt>{t('Now window')}</dt>
					<dd>
						{debug.resolverOptions.nowWindow}ms{' '}
						<small>
							({t('safeNow')} {formatRelativeTime(debug.now + debug.resolverOptions.nowWindow, debug.now)})
						</small>
					</dd>
				</div>
				<div>
					<dt>{t('Ideal gap before')}</dt>
					<dd>{debug.resolverOptions.idealGapBefore}ms</dd>
				</div>
			</dl>
		</div>
	)
}
