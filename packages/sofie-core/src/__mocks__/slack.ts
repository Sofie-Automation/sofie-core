import { vi } from 'vitest'
import type { IncomingWebhookResult } from '@slack/webhook'
import { SofieError } from '@sofie-automation/corelib/dist/error'

export async function sendSlackMessageToWebhook(message: string, _webhookURL: string): Promise<IncomingWebhookResult> {
	return new Promise((resolve, reject) => {
		const result: IncomingWebhookResult = { text: message }
		process.nextTick(() => {
			if (message.match(/error/)) {
				reject(new SofieError(500, 'Failed to send slack message'))
			} else {
				resolve(result)
			}
		})
	})
}

const mockSender = vi.fn(sendSlackMessageToWebhook)

export function setup(): any {
	return {
		sendSlackMessageToWebhook: mockSender,
	}
}
