import type { DatastorePersistenceMode } from '../common.js'
import type { IEventContext } from './index.js'
import type { IShowStyleUserContext } from './showStyleContext.js'
import type { IPartAndPieceActionContext } from './partsAndPieceActionContext.js'
import type { IExecuteTSRActionsContext, ITriggerIngestChangeContext } from './executeTsrActionContext.js'
import type { IRouteSetMethods } from './routeSetContext.js'
import type { ITTimersContext } from './tTimersContext.js'
import type { IPlayoutActionContext } from './playoutActionContext.js'
import type { IBrandingMutateMethods } from './brandingContext.js'
import type { IPlayoutUserNotesContext } from './baseContext.js'
import type { IBlueprintNote } from '../lib.js'

/** Actions */
export interface IDataStoreMethods {
	/**
	 * Setting a value in the datastore allows us to overwrite parts of a timeline content object with that value
	 * @param key Key to use when referencing from the timeline object
	 * @param value Value to overwrite the timeline object's content with.
	 * If it is an object or array, none of its field names (at any depth) may contain `.` or null bytes, or start with `$`.
	 * Such values are rejected, as they can't be published to the UI.
	 * @param mode In temporary mode the value may be removed when the key is no longer on the timeline
	 */
	setTimelineDatastoreValue(key: string, value: any, mode: DatastorePersistenceMode): Promise<void>
	/** Deletes a previously set value from the datastore */
	removeTimelineDatastoreValue(key: string): Promise<void>
}
export interface IDataStoreActionExecutionContext extends IDataStoreMethods, IShowStyleUserContext, IEventContext {}

/**
 * Notes with a `localId` belong to the `current` PartInstance by default, or the `next` PartInstance when there is no `current`
 */
export interface IActionExecutionContext
	extends
		IShowStyleUserContext,
		IPlayoutUserNotesContext,
		IEventContext,
		IDataStoreMethods,
		IPartAndPieceActionContext,
		IExecuteTSRActionsContext,
		ITriggerIngestChangeContext,
		IRouteSetMethods,
		ITTimersContext,
		IPlayoutActionContext,
		IBrandingMutateMethods {
	/** Display a note to the user. See `IPlayoutUserNotesContext.notifyUserNote` */
	notifyUserNote(note: IBlueprintNote, part?: 'current' | 'next'): void

	/** Fetch the showstyle config for the specified part */
	// getNextShowStyleConfig(): Readonly<{ [key: string]: ConfigItemValue }>
	/** Misc actions */
	// updateAction(newManifest: Pick<IBlueprintAdLibActionManifest, 'description' | 'payload'>): void // only updates itself. to allow for the next one to do something different
	// executePeripheralDeviceAction(deviceId: string, functionName: string, args: any[]): Promise<any>
	// openUIDialogue(message: string) // ?????
}
