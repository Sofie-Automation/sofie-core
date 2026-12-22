import { createRequire } from 'node:module'
import type * as ThreadedClassPkg from 'threadedclass'

/**
 * This can't be a normal import, as no form of it works everywhere that this gets loaded:
 * - Node can't detect `threadedClass` as a named export of the CommonJS package
 * - tsx (used to run the server in development) gives `undefined` for the default import, when loading this in a worker thread
 */
export const { threadedClass } = createRequire(import.meta.url)('threadedclass') as typeof ThreadedClassPkg
