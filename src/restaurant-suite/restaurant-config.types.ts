import type { RestaurantModuleId } from './restaurant-module-ids';
import { DEFAULT_RESTAURANT_MODULES } from './restaurant-module-ids';

export type RestaurantOrderApprovalMode =
  | 'direct'
  | 'waiter'
  | 'manager'
  | 'session_required';

export type RestaurantSessionMode = 'auto_on_order' | 'waiter' | 'manager';

export type RestaurantSuiteSettings = {
  timezone?: string;
  orderApprovalMode?: RestaurantOrderApprovalMode;
  sessionMode?: RestaurantSessionMode;
  customerQrOrdering?: boolean;
  waiterOrdering?: boolean;
  notificationSound?: boolean;
  quickReviewUrl?: string | null;
  tipPresetsInr?: number[];
  tableLimit?: number;
  waiterLimit?: number;
};

export type RestaurantSuiteConfig = {
  modules: Record<RestaurantModuleId, boolean>;
  settings: RestaurantSuiteSettings;
  byLocation?: Record<string, Partial<RestaurantSuiteSettings>>;
};

export function parseRestaurantConfig(raw: Record<string, unknown> | undefined): RestaurantSuiteConfig {
  const modules = {
    ...DEFAULT_RESTAURANT_MODULES,
    ...((raw?.modules as Record<string, boolean>) ?? {}),
  } as Record<RestaurantModuleId, boolean>;
  const settings: RestaurantSuiteSettings = {
    orderApprovalMode: 'direct',
    sessionMode: 'auto_on_order',
    customerQrOrdering: true,
    waiterOrdering: true,
    ...((raw?.settings as RestaurantSuiteSettings) ?? {}),
  };
  const byLocation = (raw?.byLocation as Record<string, Partial<RestaurantSuiteSettings>>) ?? undefined;
  return { modules, settings, byLocation };
}