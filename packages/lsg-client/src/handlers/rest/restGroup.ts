import type { Configuration } from '@sofie-automation/openapi'
import { SofieActionError } from './sofieActionError.js'

/** One group of REST actions. Structures call these methods with plain ids, never the generated request shapes. */
export abstract class RestGroup {
	constructor(protected readonly config: Configuration) {}

	/** Runs one REST call. The result arrives through the LSG, so only failure is reported, as a SofieActionError. */
	protected async call(request: () => Promise<unknown>): Promise<void> {
		try {
			await request()
		} catch (error) {
			throw await SofieActionError.from(error)
		}
	}
}
