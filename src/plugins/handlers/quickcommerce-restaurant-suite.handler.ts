import type { PluginHandler } from '../plugin-handler.interface';
import type { PluginConfigSchema, BusinessPluginConfig } from '../plugin-listing.types';
import { DEFAULT_RESTAURANT_MODULES } from '../../restaurant-suite/restaurant-module-ids';

const defaultConfigSchema: PluginConfigSchema = {
  fields: [
    {
      key: 'modules.table_qr',
      label: 'Table & QR',
      type: 'boolean',
      default: true,
      scope: 'business',
    },
    {
      key: 'settings.customerQrOrdering',
      label: 'Customer QR ordering',
      type: 'boolean',
      default: true,
      scope: 'business',
    },
    {
      key: 'settings.quickReviewUrl',
      label: 'QuickReview URL (optional)',
      type: 'string',
      scope: 'business',
    },
  ],
};

function normalizeRaw(raw: Record<string, unknown>): Record<string, unknown> {
  if (raw.modules && typeof raw.modules === 'object') return raw;
  const modules = { ...DEFAULT_RESTAURANT_MODULES };
  for (const [key, val] of Object.entries(raw)) {
    if (key.startsWith('modules.')) {
      const id = key.slice('modules.'.length);
      modules[id as keyof typeof modules] = Boolean(val);
    }
  }
  const settings = (raw.settings as Record<string, unknown>) ?? {};
  for (const [key, val] of Object.entries(raw)) {
    if (key.startsWith('settings.')) {
      settings[key.slice('settings.'.length)] = val;
    }
  }
  return { modules, settings, byLocation: raw.byLocation };
}

export const quickcommerceRestaurantSuiteHandler: PluginHandler = {
  id: 'quickcommerce-restaurant-suite',
  name: 'QuickPick Restaurant Suite',
  description:
    'Restaurant table QR ordering, live floor, KOT, and session billing on QuickPick. See Plugin Store long description for setup steps.',
  supportedSurfaces: ['quickcommerce.menu.guest', 'quickcommerce.admin', 'qr.preview'],
  defaultConfigSchema,
  validateConfig(raw) {
    return normalizeRaw((raw ?? {}) as Record<string, unknown>) as BusinessPluginConfig;
  },
  getContrib(config, surface, ctx) {
    if (surface === 'quickcommerce.admin') {
      return {
        kind: 'restaurant-suite-admin',
        businessId: ctx.businessId,
        locationId: ctx.locationId ?? null,
      };
    }
    if (surface === 'quickcommerce.menu.guest') {
      const settings = (config.settings as Record<string, unknown>) ?? {};
      return {
        kind: 'restaurant-suite-guest',
        quickReviewUrl: (settings.quickReviewUrl as string) ?? null,
      };
    }
    if (surface === 'qr.preview') {
      return { kind: 'restaurant-table-qr-hint' };
    }
    return null;
  },
};