export type PluginConfigFieldType = 'string' | 'boolean' | 'color' | 'textarea';

export type PluginConfigFieldSchema = {
  key: string;
  label: string;
  type: PluginConfigFieldType;
  default?: string | boolean;
  maxLength?: number;
  scope?: 'business' | 'location';
  placeholder?: string;
};

export type PluginConfigSchema = {
  fields: PluginConfigFieldSchema[];
};

export type PluginPricingListing = {
  kind: 'free' | 'planCodes' | 'businessAllowList';
  planCodes?: string[];
  businessIds?: string[];
};

export type PluginFunctionDefinition = {
  triggerId: string;
  actionId: string;
  placementId: string;
};

export type PluginModuleCatalogEntry = {
  id: string;
  name: string;
  planCodes?: string[];
};

export type PluginListingJson = {
  category: string;
  iconUrl?: string | null;
  screenshotUrls?: string[];
  developer?: string;
  version?: string;
  requiredPermissions?: string[];
  configSchema?: PluginConfigSchema;
  functionDefinition?: PluginFunctionDefinition;
  pricing?: PluginPricingListing;
  eligibleBusinessCategories?: string[];
  moduleCatalog?: PluginModuleCatalogEntry[];
};

export type BusinessPluginConfig = Record<string, unknown> & {
  byLocation?: Record<string, Record<string, unknown>>;
};