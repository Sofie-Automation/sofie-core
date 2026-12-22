import { createContext, createElement, useContext, type ReactNode } from 'react'
import type { SofieClient } from '#client-sdk/client/index.js'

const SofieContext = createContext<SofieClient | undefined>(undefined)

/**
 * Makes a client available to the hooks of every component below it.
 * Imported from `@sofie-automation/client-sdk/react`.
 */
export function SofieProvider({ client, children }: { client: SofieClient; children?: ReactNode }): ReactNode {
	return createElement(SofieContext.Provider, { value: client }, children)
}

/**
 * The client of the nearest SofieProvider.
 * Imported from `@sofie-automation/client-sdk/react`.
 */
export function useSofieClient(): SofieClient {
	const client = useContext(SofieContext)
	if (!client) throw new Error('useSofieClient() and useSofie() need a SofieProvider above the component')
	return client
}
