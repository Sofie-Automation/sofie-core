import type { EvaluationBase } from '@sofie-automation/meteor-lib/dist/collections/Evaluations'
import { getRandomId, getSofieHostUrl } from '@sofie-automation/corelib/dist/lib'
import { getCurrentTime, deferAsync } from '../lib/lib.js'
import { logger } from '../logging.js'
import _ from 'underscore'
import { fetchStudioLight } from '../optimizations.js'
import { sendSlackMessageToWebhook } from './integration/slack.js'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import { Evaluations, RundownPlaylists } from '../collections/index.js'
import { applyAndValidateOverrides } from '@sofie-automation/corelib/dist/settings/objectWithOverrides'
import type { VerifiedRundownPlaylistForUserAction } from '../security/check.js'
import { SofieError } from '@sofie-automation/corelib/dist/error'
import type { EvaluationId } from '@sofie-automation/corelib/dist/dataModel/Ids'

export async function saveEvaluation(
	_playlist: VerifiedRundownPlaylistForUserAction,
	evaluation: EvaluationBase
): Promise<void> {
	await Evaluations.insertAsync({
		...evaluation,
		_id: getRandomId<EvaluationId>(),
		userId: null,
		timestamp: getCurrentTime(),
	})
	logger.info({
		message: 'evaluation',
		evaluation: evaluation,
	})

	deferAsync(async () => {
		const studio = await fetchStudioLight(evaluation.studioId)
		if (!studio) throw new SofieError(500, `Studio ${evaluation.studioId} not found!`)
		const studioSettings = applyAndValidateOverrides(studio.settingsWithOverrides).obj

		const webhookUrls = _.compact((studioSettings.slackEvaluationUrls || '').split(','))

		if (webhookUrls.length) {
			// Only send notes if not everything is OK
			const evaluationLevel = _.find(evaluation.answers, (_answer, key) => {
				return key === 'q0'
			})
			const evaluationMessage = _.find(evaluation.answers, (_answer, key) => {
				return key === 'q1'
			})
			const evaluationProducer = _.find(evaluation.answers, (_answer, key) => {
				return key === 'q2'
			})

			let slackMessage = 'Evaluation!'
			switch (evaluationLevel) {
				case 'nothing':
					slackMessage = ':heavy_check_mark: Hey! Fra '
					break
				case 'minor':
					slackMessage = ':grey_question: Ehm! Fra '
					break
				case 'major':
					slackMessage = ':warning: Uh-oh! Fra '
					break
			}

			// only send message for evaluations with content
			if (evaluationMessage) {
				const playlist = (await RundownPlaylists.findOneAsync(evaluation.playlistId, {
					projection: {
						_id: 1,
						name: 1,
					},
				})) as Pick<DBRundownPlaylist, '_id' | 'name'>

				const hostUrl = getSofieHostUrl()

				slackMessage +=
					'rundown ' +
					(hostUrl && playlist
						? '*<' + hostUrl + '/rundown/' + playlist._id + '|' + playlist.name + '>*'
						: playlist?.name || 'N/A') +
					(hostUrl ? ' in ' + hostUrl.replace(/http:\/\/|https:\/\//, '') : '') +
					'\n' +
					evaluationMessage +
					'\n' +
					'_' +
					evaluationProducer +
					'_'

				await Promise.all(
					webhookUrls.map(async (webhookUrl) => sendSlackMessageToWebhook(slackMessage, webhookUrl))
				)
			}
		}
	})
}
