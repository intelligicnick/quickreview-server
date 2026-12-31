import { MemberRole, MANAGER_ROLES } from '../members/member-role.enum';

export type RestaurantPermission =
  | 'manage_tables'
  | 'live_floor'
  | 'waiter_orders'
  | 'kitchen_view'
  | 'billing'
  | 'settings'
  | 'analytics'
  | 'approvals';

const MATRIX: Record<MemberRole, RestaurantPermission[]> = {
  [MemberRole.BUSINESS_OWNER]: [
    'manage_tables',
    'live_floor',
    'waiter_orders',
    'kitchen_view',
    'billing',
    'settings',
    'analytics',
    'approvals',
  ],
  [MemberRole.BUSINESS_ADMIN]: [
    'manage_tables',
    'live_floor',
    'waiter_orders',
    'kitchen_view',
    'billing',
    'settings',
    'analytics',
    'approvals',
  ],
  [MemberRole.RESTAURANT_MANAGER]: [
    'manage_tables',
    'live_floor',
    'waiter_orders',
    'kitchen_view',
    'billing',
    'settings',
    'analytics',
    'approvals',
  ],
  [MemberRole.STAFF]: ['live_floor', 'waiter_orders'],
  [MemberRole.WAITER]: ['waiter_orders', 'live_floor'],
  [MemberRole.KITCHEN]: ['kitchen_view'],
  [MemberRole.CASHIER]: ['billing', 'live_floor'],
};

export function hasRestaurantPermission(role: MemberRole, perm: RestaurantPermission): boolean {
  return MATRIX[role]?.includes(perm) ?? false;
}

export function isRestaurantManager(role: MemberRole): boolean {
  return MANAGER_ROLES.includes(role);
}