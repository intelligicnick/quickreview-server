import type { CatalogTabConfig } from '../catalog/catalog-config';

const ORDERS_TAB: CatalogTabConfig = {
  id: 'orders',
  label: 'Orders',
  enabled: true,
};

/** Insert Orders tab before unavailable when cart checkout is on. */
export function copyTabsWithOrders(
  tabs: CatalogTabConfig[],
  menuCartEnabled: boolean,
): CatalogTabConfig[] {
  if (!menuCartEnabled) return tabs;
  if (tabs.some((t) => t.id === 'orders')) return tabs;
  const unavailableIdx = tabs.findIndex((t) => t.id === 'unavailable');
  if (unavailableIdx < 0) return [...tabs, ORDERS_TAB];
  return [...tabs.slice(0, unavailableIdx), ORDERS_TAB, ...tabs.slice(unavailableIdx)];
}