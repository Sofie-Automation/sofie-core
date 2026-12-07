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
	/**
	 * Display a note to the user.
	 * Calling this again with the same `localId` replaces the earlier note
	 */
	notifyUserNote(note: IBlueprintNote): void
	/**
	 * Display a notification to the user of an error
	 * @deprecated Use `notifyUserNote` with `severity: NoteSeverity.ERROR`, and a `localId` where the note may change
	 */
	notifyUserError(message: string, params?: { [key: string]: any }): void
	/**
	 * Display a notification to the user of a warning
	 * @deprecated Use `notifyUserNote` with `severity: NoteSeverity.WARNING`, and a `localId` where the note may change
	 */
	notifyUserWarning(message: string, params?: { [key: string]: any }): void
	/**
	 * Display a notification to the user of a note
	 * @deprecated Use `notifyUserNote` with `severity: NoteSeverity.INFO`, and a `localId` where the note may change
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

/**
 * Notes for a context which operates on a single PartInstance.
 * Notes with a `localId` are kept until the PartInstance is reset or removed, and replace any note with the same `localId` in the Segment,
 * including those produced during ingest.
 * Notes without a `localId` follow the lifecycle of the method being called
 */
export interface IPartInstanceUserNotesContext extends IUserNotesContext {
	/**
	 * Hide the note with this `localId` in the Segment, including one produced during ingest.
	 * Replaces any note with this `localId` previously set by this PartInstance
	 */
	suppressUserNote(localId: string): void
	/**
	 * Remove the note or suppression with this `localId` previously set by this PartInstance.
	 * The note produced during ingest, if any, becomes visible again
	 */
	removeUserNote(localId: string): void
}

/**
 * Notes for a context which can operate on the current or next PartInstance.
 * Notes with a `localId` are kept until the PartInstance is reset or removed, and replace any note with the same `localId` in the Segment,
 * including those produced during ingest.
 * Notes without a `localId` follow the lifecycle of the method being called, and ignore `part`
 */
export interface IPlayoutUserNotesContext extends IUserNotesContext {
	/**
	 * Display a note to the user.
	 * @param part The PartInstance a note with a `localId` belongs to. See the context for the default
	 */
	notifyUserNote(note: IBlueprintNote, part?: 'current' | 'next'): void
	/**
	 * Hide the note with this `localId` in the Segment of the PartInstance, including one produced during ingest.
	 * Replaces any note with this `localId` previously set by the PartInstance
	 * @param part The PartInstance the suppression belongs to. See the context for the default
	 */
	suppressUserNote(localId: string, part?: 'current' | 'next'): void
	/**
	 * Remove the note or suppression with this `localId` previously set by the PartInstance.
	 * The note produced during ingest, if any, becomes visible again
	 * @param part The PartInstance the note belongs to. See the context for the default
	 */
	removeUserNote(localId: string, part?: 'current' | 'next'): void
}
