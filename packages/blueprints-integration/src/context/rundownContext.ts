import type { IBlueprintSegmentRundown } from '../documents/index.js'
import type { IUserNotesContext } from './baseContext.js'
import type { IPackageInfoContext } from './packageInfoContext.js'
import type { IShowStyleContext } from './showStyleContext.js'
import type { IExecuteTSRActionsContext } from './executeTsrActionContext.js'
import type { IDataStoreMethods } from './adlibActionContext.js'
import type { ITTimersContext } from './tTimersContext.js'
import type { Time } from '../common.js'
import type { IBlueprintSegmentNote } from '../lib.js'

export interface IRundownContext extends IShowStyleContext {
	readonly rundownId: string
	readonly playlistId: string
	readonly rundown: Readonly<IBlueprintSegmentRundown>

	/** Actual time of playback starting for the playlist (undefined if not started) */
	readonly startedPlayback: Time | undefined
}

export interface IRundownUserContext extends IUserNotesContext, IRundownContext {}

export interface IRundownActivationContext
	extends IRundownContext, IExecuteTSRActionsContext, IDataStoreMethods, ITTimersContext {
	/** Info about the RundownPlaylist state before the Activation / Deactivation event */
	readonly previousState: IRundownActivationContextState
	readonly currentState: IRundownActivationContextState
}

export interface ISegmentUserContext extends IUserNotesContext, IRundownContext, IPackageInfoContext {
	/**
	 * Display a note to the user, on the Part with `partExternalId`, or on the Segment.
	 * Calling this again with the same `localId` in this Segment replaces the earlier note
	 */
	notifyUserNote(note: IBlueprintSegmentNote): void
	/**
	 * Display a notification to the user of an error
	 * @deprecated Use `notifyUserNote` with `severity: NoteSeverity.ERROR`, and a `localId` where the note may change
	 */
	notifyUserError: (message: string, params?: { [key: string]: any }, partExternalId?: string) => void
	/**
	 * Display a notification to the user of a warning
	 * @deprecated Use `notifyUserNote` with `severity: NoteSeverity.WARNING`, and a `localId` where the note may change
	 */
	notifyUserWarning: (message: string, params?: { [key: string]: any }, partExternalId?: string) => void
	/**
	 * Display a notification to the user of a note
	 * @deprecated Use `notifyUserNote` with `severity: NoteSeverity.INFO`, and a `localId` where the note may change
	 */
	notifyUserInfo: (message: string, params?: { [key: string]: any }, partExternalId?: string) => void
}

/** Info about the RundownPlaylist state at a point in time */
export interface IRundownActivationContextState {
	/** If the playlist was active */
	active: boolean
	/** If the playlist was in rehearsal mode */
	rehearsal: boolean
	/** Timestamp when the playlist was last reset. Used to silence a few errors upon reset.*/
	resetTime?: number
}
