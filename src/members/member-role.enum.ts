export enum MemberRole {
  BUSINESS_OWNER = 'BUSINESS_OWNER',
  BUSINESS_ADMIN = 'BUSINESS_ADMIN',
  STAFF = 'STAFF',
  RESTAURANT_MANAGER = 'RESTAURANT_MANAGER',
  WAITER = 'WAITER',
  KITCHEN = 'KITCHEN',
  CASHIER = 'CASHIER',
}

export const MANAGER_ROLES: MemberRole[] = [
  MemberRole.BUSINESS_OWNER,
  MemberRole.BUSINESS_ADMIN,
  MemberRole.RESTAURANT_MANAGER,
];

export const ALL_MEMBER_ROLES: MemberRole[] = [
  MemberRole.BUSINESS_OWNER,
  MemberRole.BUSINESS_ADMIN,
  MemberRole.STAFF,
  MemberRole.RESTAURANT_MANAGER,
  MemberRole.WAITER,
  MemberRole.KITCHEN,
  MemberRole.CASHIER,
];

export const RESTAURANT_FLOOR_ROLES: MemberRole[] = [
  MemberRole.RESTAURANT_MANAGER,
  MemberRole.WAITER,
  MemberRole.KITCHEN,
  MemberRole.CASHIER,
];
