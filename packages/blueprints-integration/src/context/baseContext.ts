import type { IBlueprintNote } from '../lib.js'

/**
 * Base context type that all others should extend from.
 * This is to provide logging and some other utilities
 */
export interface ICommonContext {
	/**
	 * Hash a string. Will return a unique string, to be used for all _id:s that are to be inserted in database
	 * @param originString A representation of the origin of the hash (for logging)
	 * @param originIsNotUnique If the originString is not guaranteed to be unique, set this to true
	 */
	getHashId: (originString: string, originIsNotUnique?: boolean) => string
	/** Un-hash, is return the string that created the hash */
	unhashId: (hash: string) => string

	/** Log a message to the sofie log with level 'debug' */
	logDebug: (message: string) => void
	/** Log a message to the sofie log with level 'info' */
	logInfo: (message: string) => void
	/** Log a message to the sofie log with level 'warn' */
	logWarning: (message: string) => void
	/** Log a message to the sofie log with level 'error' */
	logError: (message: string) => void
}

export function isCommonContext(obj: unknown): obj is ICommonContext {
	if (!obj || typeof obj !== 'object') {
		return false
	}

	const { getHashId, unhashId, logDebug, logInfo, logWarning, logError } = obj as ICommonContext

	return (
		typeof getHashId === 'function' &&
		typeof unhashId === 'function' &&
		typeof logDebug === 'function' &&
		typeof logInfo === 'function' &&
		typeof logWarning === 'function' &&
		typeof logError === 'function'
	)
}

export interface IUserNotesContext extends ICommonContext {
	/** Display a note to the user. Replaces any earlier note with the same `localId` */
	notifyUserNote(note: IBlueprintNote): void
	/**
	 * Display a notification to the user of an error
	 * @deprecated Use `notifyUserNote`
	 */
	notifyUserError(message: string, params?: { [key: string]: any }): void
	/**
	 * Display a notification to the user of a warning
	 * @deprecated Use `notifyUserNote`
	 */
	notifyUserWarning(message: string, params?: { [key: string]: any }): void
	/**
	 * Display a notification to the user of a note
	 * @deprecated Use `notifyUserNote`
	 */
	notifyUserInfo(message: string, params?: { [key: string]: any }): void
}

export function isUserNotesContext(obj: unknown): obj is IUserNotesContext {
	if (!isCommonContext(obj)) {
		return false
	}

	// eslint-disable-next-line @typescript-eslint/unbound-method
	const { notifyUserNote, notifyUserError, notifyUserWarning, notifyUserInfo } = obj as IUserNotesContext

	return (
		typeof notifyUserNote === 'function' &&
		typeof notifyUserError === 'function' &&
		typeof notifyUserWarning === 'function' &&
		typeof notifyUserInfo === 'function'
	)
}

/** Notes for a context which operates on a single PartInstance. Notes with a `localId` last until it is reset */
export interface IPartInstanceUserNotesContext extends IUserNotesContext {
	/** Hide the note with this `localId` in the Segment, including one from ingest */
	suppressUserNote(localId: string): void
	/** Remove the note or suppression with this `localId` set by this PartInstance */
	removeUserNote(localId: string): void
}

/** Notes for a context which can operate on the current or next PartInstance. Notes with a `localId` last until it is reset */
export interface IPlayoutUserNotesContext extends IUserNotesContext {
	/**
	 * Display a note to the user. Replaces any earlier note with the same `localId`
	 * @param part The PartInstance for a note with a `localId`. The default depends on the context
	 */
	notifyUserNote(note: IBlueprintNote, part?: 'current' | 'next'): void
	/**
	 * Hide the note with this `localId` in the Segment, including one from ingest
	 * @param part The PartInstance the suppression belongs to. The default depends on the context
	 */
	suppressUserNote(localId: string, part?: 'current' | 'next'): void
	/**
	 * Remove the note or suppression with this `localId` set by the PartInstance
	 * @param part The PartInstance the note belongs to. The default depends on the context
	 */
	removeUserNote(localId: string, part?: 'current' | 'next'): void
}
