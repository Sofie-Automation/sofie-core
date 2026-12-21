import { z } from 'zod'
import type { ShowStyleBaseId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { MongoFieldSpecifierOnesStrict } from '@sofie-automation/corelib/dist/mongo'
import { applyAndValidateOverrides } from '@sofie-automation/corelib/dist/settings/objectWithOverrides'
import type { ReadonlyDeep } from 'type-fest'
import { CustomCollectionName, MeteorPubSub } from '@sofie-automation/meteor-lib/dist/api/pubsub'
import type { DBShowStyleBase, UIShowStyleBase } from '@sofie-automation/corelib/dist/dataModel/ShowStyleBase'
import { type Complete, literal } from '@sofie-automation/corelib/dist/lib'
import {
	type SetupObserversResult,
	setUpOptimizedObserverArray,
	type TriggerUpdate,
} from '../lib/customPublication/index.js'
import { ShowStyleBases } from '../collections/index.js'
import { check } from '../lib/check.js'
import { triggerWriteAccessBecauseNoCheckNecessary } from '../security/securityVerify.js'
import type { PublicationRegistry } from '../publicationRegistry.js'

interface UIShowStyleBaseArgs {
	readonly showStyleBaseId: ShowStyleBaseId
}

type UIShowStyleBaseState = Record<string, never>

interface UIShowStyleBaseUpdateProps {
	invalidateShowStyle: boolean
}

type ShowStyleBaseFields =
	'_id' | 'name' | 'outputLayersWithOverrides' | 'sourceLayersWithOverrides' | 'hotkeyLegend' | 'abChannelDisplay'
const fieldSpecifier = literal<MongoFieldSpecifierOnesStrict<Pick<DBShowStyleBase, ShowStyleBaseFields>>>({
	_id: 1,
	name: 1,
	outputLayersWithOverrides: 1,
	sourceLayersWithOverrides: 1,
	hotkeyLegend: 1,
	abChannelDisplay: 1,
})

async function setupUIShowStyleBasePublicationObservers(
	args: ReadonlyDeep<UIShowStyleBaseArgs>,
	triggerUpdate: TriggerUpdate<UIShowStyleBaseUpdateProps>
): Promise<SetupObserversResult> {
	// Set up observers:
	return [
		ShowStyleBases.observeChanges(
			args.showStyleBaseId,
			{
				added: () => triggerUpdate({ invalidateShowStyle: true }),
				changed: () => triggerUpdate({ invalidateShowStyle: true }),
				removed: () => triggerUpdate({ invalidateShowStyle: true }),
			},
			{
				projection: fieldSpecifier,
			}
		),
	]
}
async function manipulateUIShowStyleBasePublicationData(
	args: UIShowStyleBaseArgs,
	_state: Partial<UIShowStyleBaseState>,
	_updateProps: Partial<UIShowStyleBaseUpdateProps> | undefined
): Promise<UIShowStyleBase[] | null> {
	// Prepare data for publication:

	// Ignore _updateProps, as we arent caching anything so we have to rerun from scratch no matter what

	const showStyleBase = (await ShowStyleBases.findOneAsync(args.showStyleBaseId, { projection: fieldSpecifier })) as
		Pick<DBShowStyleBase, ShowStyleBaseFields> | undefined
	if (!showStyleBase) return []

	const resolvedOutputLayers = applyAndValidateOverrides(showStyleBase.outputLayersWithOverrides).obj
	const resolvedSourceLayers = applyAndValidateOverrides(showStyleBase.sourceLayersWithOverrides).obj

	return [
		literal<Complete<UIShowStyleBase>>({
			_id: showStyleBase._id,
			name: showStyleBase.name,
			sourceLayers: resolvedSourceLayers,
			outputLayers: resolvedOutputLayers,
			hotkeyLegend: showStyleBase.hotkeyLegend,
			abChannelDisplay: showStyleBase.abChannelDisplay,
		}),
	]
}

export function registerShowStyleUIPublications(registry: PublicationRegistry): void {
	registry.customPublish(
		MeteorPubSub.uiShowStyleBase,
		CustomCollectionName.UIShowStyleBase,
		async (_context, pub, showStyleBaseId: ShowStyleBaseId) => {
			check(showStyleBaseId, z.string())

			triggerWriteAccessBecauseNoCheckNecessary()

			await setUpOptimizedObserverArray<
				UIShowStyleBase,
				UIShowStyleBaseArgs,
				UIShowStyleBaseState,
				UIShowStyleBaseUpdateProps
			>(
				`pub_${MeteorPubSub.uiShowStyleBase}_${showStyleBaseId}`,
				{ showStyleBaseId },
				setupUIShowStyleBasePublicationObservers,
				manipulateUIShowStyleBasePublicationData,
				pub
			)
		}
	)
}
