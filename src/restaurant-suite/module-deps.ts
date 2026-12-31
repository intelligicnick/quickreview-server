import type { RestaurantModuleId } from './restaurant-module-ids';

const DEPS: Partial<Record<RestaurantModuleId, RestaurantModuleId[]>> = {
  waiter_staff: ['table_qr'],
  customer_assist: ['table_qr'],
  kitchen_kot: ['table_qr'],
  table_billing: ['table_qr', 'waiter_staff'],
  reservations: ['table_qr'],
  analytics: ['table_qr'],
  advanced_controls: ['waiter_staff', 'table_billing'],
  kitchen_kds: ['kitchen_kot'],
  split_billing: ['table_billing'],
};

export function moduleDependencies(id: RestaurantModuleId): RestaurantModuleId[] {
  return DEPS[id] ?? [];
}

export function assertModuleDeps(
  modules: Record<string, boolean>,
  enabling: RestaurantModuleId,
): string | null {
  for (const dep of moduleDependencies(enabling)) {
    if (!modules[dep]) {
      return `Enable ${dep} before ${enabling}`;
    }
  }
  return null;
}

export function dependentsOf(id: RestaurantModuleId): RestaurantModuleId[] {
  const out: RestaurantModuleId[] = [];
  for (const [mod, deps] of Object.entries(DEPS)) {
    if (deps?.includes(id)) out.push(mod as RestaurantModuleId);
  }
  return out;
}