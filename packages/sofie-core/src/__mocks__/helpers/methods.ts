import type { IMeteorCall } from '@sofie-automation/meteor-lib/dist/api/methods'
import { type AnyMethodApiRegistration, MethodRegistry } from '../../methodRegistry.js'
import { makeMeteorCallForRegistry } from '../../api/meteorCall.js'
import { USER_PERMISSIONS_HEADER } from '../../security/auth.js'
import type { MethodContext } from '../../api/methodContext.js'

/**
 * Test helper: build an `IMeteorCall` backed by a fresh `MethodRegistry` containing only the given
 * API registrations, dispatching each call straight through the registry (no DDP transport).
 *
 * Each suite passes the specific API(s) it exercises, so tests declare their method dependencies
 * explicitly and don't drag in the whole API graph. For example:
 *   const MeteorCall = makeMeteorCallForTest({ methods: ClientAPIMethods, class: ServerClientAPIClass })
 *
 * If a suite calls a method it hasn't registered, the call rejects with a 404 - add that API's
 * registration to the array.
 */
export function makeMeteorCallForTest(
	registrations: AnyMethodApiRegistration | AnyMethodApiRegistration[],
	context: MethodContext = getMethodContext()
): IMeteorCall {
	const registry = new MethodRegistry()
	for (const registration of [registrations].flat()) registry.registerApi(registration)

	return makeMeteorCallForRegistry(registry, () => context)
}

export function getMethodContext(): MethodContext {
	return {
		connection: {
			id: 'connectionId',
			signal: new AbortController().signal, // noop signal for tests
			close: () => null,
			onClose: (_callback: () => void) => {
				// noop
			},
			clientAddress: '1.1.1.1',
			httpHeaders: {
				// Default to full permissions for tests
				[USER_PERMISSIONS_HEADER]: 'admin',
			},
		},
		unblock: () => {
			// noop
		},
	}
}
