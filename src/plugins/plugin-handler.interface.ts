import type { PluginConfigSchema } from './plugin-listing.types';
import type { PluginSurface } from './function-catalog';

export type PluginHandlerMeta = {
  id: string;
  name: string;
  description: string;
  defaultConfigSchema: PluginConfigSchema;
  supportedSurfaces: PluginSurface[];
};

export type PluginContribContext = {
  businessId: string;
  locationId?: string;
  locationName?: string;
  /** Public review URL when locationId is set and review code exists */
  link?: string;
};

export type PluginContribPayload = Record<string, unknown>;

export type PluginHandler = PluginHandlerMeta & {
  validateConfig(config: unknown, schema?: PluginConfigSchema): Record<string, unknown>;
  getContrib(
    config: Record<string, unknown>,
    surface: PluginSurface,
    ctx: PluginContribContext,
  ): PluginContribPayload | null;
  onUninstall?(opts: { purge: boolean }): Promise<void> | void;
};