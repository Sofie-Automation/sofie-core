import type { PublicationRegistry } from './publicationRegistry.js'

import { registerBucketsPublications } from './publications/buckets.js'
import { registerBlueprintUpgradeStatusPublications } from './publications/blueprintUpgradeStatus/publication.js'
import { registerIngestStatusPublications } from './publications/ingestStatus/publication.js'
import { registerExternalEventSubscriptionsPublications } from './publications/externalEventSubscriptions.js'
import { registerExpectedPackagesPublications } from './publications/packageManager/expectedPackages/publication.js'
import { registerPackageContainersPublications } from './publications/packageManager/packageContainers.js'
import { registerPlayoutContextPublications } from './publications/packageManager/playoutContext.js'
import { registerBucketContentStatusUIPublications } from './publications/pieceContentStatusUI/bucket/publication.js'
import { registerRundownContentStatusUIPublications } from './publications/pieceContentStatusUI/rundown/publication.js'
import { registerOrganizationPublications } from './publications/organization.js'
import { registerPartsUIPublications } from './publications/partsUI/publication.js'
import { registerPartInstancesUIPublications } from './publications/partInstancesUI/publication.js'
import { registerAdLibActionsUIPublications } from './publications/adLibActionsUI/publication.js'
import { registerAdLibPiecesUIPublications } from './publications/adLibPiecesUI/publication.js'
import { registerPieceInstancesUIPublications } from './publications/pieceInstancesUI/publication.js'
import { registerPiecesUIPublications } from './publications/piecesUI/publication.js'
import { registerPeripheralDevicePublications } from './publications/peripheralDevice.js'
import { registerPlaylistTimingStatePublications } from './publications/playlistTimingState/publication.js'
import { registerPeripheralDeviceForDevicePublications } from './publications/peripheralDeviceForDevice.js'
import { registerRundownBaselineAdLibActionsUIPublications } from './publications/rundownBaselineAdLibActionsUI/publication.js'
import { registerRundownBaselineAdLibPiecesUIPublications } from './publications/rundownBaselineAdLibPiecesUI/publication.js'
import { registerRundownPublications } from './publications/rundown.js'
import { registerRundownPlaylistPublications } from './publications/rundownPlaylist.js'
import { registerSegmentNotesUIPublications } from './publications/segmentNotesUI/publication.js'
import { registerShowStylePublications } from './publications/showStyle.js'
import { registerShowStyleUIPublications } from './publications/showStyleUI.js'
import { registerStudioPublications } from './publications/studio.js'
import { registerStudioUIPublications } from './publications/studioUI.js'
import { registerSystemPublications } from './publications/system.js'
import { registerTimelinePublications } from './publications/timeline.js'
import { registerTranslationsBundlesPublications } from './publications/translationsBundles.js'
import { registerTriggeredActionsUIPublications } from './publications/triggeredActionsUI.js'
import { registerMountedTriggersPublications } from './publications/mountedTriggers.js'
import { registerDeviceTriggersPreviewPublications } from './publications/deviceTriggersPreview.js'

/** Register every DDP publication on the given registry. */
export function registerAllPublications(registry: PublicationRegistry): void {
	registerBucketsPublications(registry)
	registerBlueprintUpgradeStatusPublications(registry)
	registerIngestStatusPublications(registry)
	registerExternalEventSubscriptionsPublications(registry)
	registerExpectedPackagesPublications(registry)
	registerPackageContainersPublications(registry)
	registerPlayoutContextPublications(registry)
	registerBucketContentStatusUIPublications(registry)
	registerRundownContentStatusUIPublications(registry)
	registerOrganizationPublications(registry)
	registerPartsUIPublications(registry)
	registerPartInstancesUIPublications(registry)
	registerAdLibActionsUIPublications(registry)
	registerAdLibPiecesUIPublications(registry)
	registerPieceInstancesUIPublications(registry)
	registerPiecesUIPublications(registry)
	registerPeripheralDevicePublications(registry)
	registerPeripheralDeviceForDevicePublications(registry)
	registerRundownBaselineAdLibActionsUIPublications(registry)
	registerRundownBaselineAdLibPiecesUIPublications(registry)
	registerPlaylistTimingStatePublications(registry)
	registerRundownPublications(registry)
	registerRundownPlaylistPublications(registry)
	registerSegmentNotesUIPublications(registry)
	registerShowStylePublications(registry)
	registerShowStyleUIPublications(registry)
	registerStudioPublications(registry)
	registerStudioUIPublications(registry)
	registerSystemPublications(registry)
	registerTimelinePublications(registry)
	registerTranslationsBundlesPublications(registry)
	registerTriggeredActionsUIPublications(registry)
	registerMountedTriggersPublications(registry)
	registerDeviceTriggersPreviewPublications(registry)
}
