export const RESTAURANT_SUITE_SLUG = 'quickcommerce-restaurant-suite';

export type RestaurantModuleId =
  | 'table_qr'
  | 'waiter_staff'
  | 'customer_assist'
  | 'kitchen_kot'
  | 'table_billing'
  | 'reservations'
  | 'menu_schedule'
  | 'engagement_loyalty'
  | 'smart_upsell'
  | 'analytics'
  | 'quickreview'
  | 'advanced_controls'
  | 'kitchen_kds'
  | 'split_billing';

export const ALL_RESTAURANT_MODULE_IDS: RestaurantModuleId[] = [
  'table_qr',
  'waiter_staff',
  'customer_assist',
  'kitchen_kot',
  'table_billing',
  'reservations',
  'menu_schedule',
  'engagement_loyalty',
  'smart_upsell',
  'analytics',
  'quickreview',
  'advanced_controls',
  'kitchen_kds',
  'split_billing',
];

export const DEFAULT_RESTAURANT_MODULES: Record<RestaurantModuleId, boolean> = {
  table_qr: true,
  waiter_staff: true,
  customer_assist: true,
  kitchen_kot: true,
  table_billing: true,
  reservations: false,
  menu_schedule: false,
  engagement_loyalty: false,
  smart_upsell: false,
  analytics: false,
  quickreview: false,
  advanced_controls: false,
  kitchen_kds: false,
  split_billing: false,
};