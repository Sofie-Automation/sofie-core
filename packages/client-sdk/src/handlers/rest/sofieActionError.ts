import { FetchError, ResponseError } from '@sofie-automation/openapi'

/** Thrown by every action when Sofie refuses it or can't be reached. */
export class SofieActionError extends Error {
	/** Always 'SofieActionError', to tell it apart from other errors. */
	override readonly name = 'SofieActionError'

	constructor(
		message: string,
		/** The HTTP status Sofie answered with. Unset when Sofie couldn't be reached. */
		public readonly status?: number
	) {
		super(message)
	}

	/** Turns whatever a REST call threw into a SofieActionError, with Sofie's own message where it sent one. */
	static async from(error: unknown): Promise<SofieActionError> {
		if (error instanceof SofieActionError) return error
		if (error instanceof ResponseError) {
			const { status, statusText } = error.response
			const body = (await error.response.json().catch(() => undefined)) as { message?: unknown } | undefined
			const message = typeof body?.message === 'string' ? body.message : statusText
			return new SofieActionError(message || `Request failed with status ${status}`, status)
		}
		if (error instanceof FetchError)
			return new SofieActionError(`Sofie couldn't be reached: ${error.cause.message}`)
		return new SofieActionError(error instanceof Error ? error.message : String(error))
	}
}
