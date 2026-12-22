import type {
	IBlueprintBrandingInfo,
	IOutputLayer,
	IShowStyleContext,
	ISourceLayer,
} from '@sofie-automation/blueprints-integration'
import type { ReadonlyDeep } from 'type-fest'
import type { ProcessedStudioConfig, ProcessedShowStyleConfig } from '../config.js'
import { getShowStyleConfigRef } from '../configRefs.js'
import type { JobStudio, ProcessedShowStyleCompound } from '../../jobs/index.js'
import type { ContextInfo } from './CommonContext.js'
import { StudioContext } from './StudioContext.js'

/** Show Style Variant */

export class ShowStyleContext extends StudioContext implements IShowStyleContext {
	constructor(
		contextInfo: ContextInfo,
		studio: ReadonlyDeep<JobStudio>,
		studioBlueprintConfig: ProcessedStudioConfig,
		public readonly showStyleCompound: ReadonlyDeep<ProcessedShowStyleCompound>,
		public readonly showStyleBlueprintConfig: ProcessedShowStyleConfig
	) {
		super(contextInfo, studio, studioBlueprintConfig)
	}

	getShowStyleConfig(): unknown {
		return this.showStyleBlueprintConfig
	}
	getShowStyleConfigRef(configKey: string): string {
		return getShowStyleConfigRef(this.showStyleCompound.showStyleVariantId, configKey)
	}
	getShowStyleSourceLayers(): Record<string, ISourceLayer | undefined> {
		return this.showStyleCompound.sourceLayers
	}
	getShowStyleOutputLayers(): Record<string, IOutputLayer | undefined> {
		return this.showStyleCompound.outputLayers
	}
	getShowStyleBrandings(): ReadonlyDeep<Record<string, IBlueprintBrandingInfo | undefined>> {
		return this.showStyleCompound.branding
	}
}
