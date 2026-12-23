/** Mirrors client `CrmState` for JSON workspace persistence. */

export type CrmWorkspaceState = {
  profile: Record<string, unknown> | null;
  customers: Record<string, unknown>[];
  followUps: Record<string, unknown>[];
  catalog: Record<string, unknown>[];
  quotations: Record<string, unknown>[];
  sales: Record<string, unknown>[];
  payments: Record<string, unknown>[];
  activities: Record<string, unknown>[];
  commerceSync: {
    lastSyncedAt: string | null;
    locationId: string | null;
    itemCount: number;
  };
};

export function emptyCrmState(): CrmWorkspaceState {
  return {
    profile: null,
    customers: [],
    followUps: [],
    catalog: [],
    quotations: [],
    sales: [],
    payments: [],
    activities: [],
    commerceSync: { lastSyncedAt: null, locationId: null, itemCount: 0 },
  };
}

export function normalizeImportedState(raw: unknown): CrmWorkspaceState {
  const base = emptyCrmState();
  if (!raw || typeof raw !== 'object') return base;
  const o = raw as Record<string, unknown>;
  return {
    profile: (o.profile as CrmWorkspaceState['profile']) ?? null,
    customers: Array.isArray(o.customers) ? (o.customers as Record<string, unknown>[]) : [],
    followUps: Array.isArray(o.followUps) ? (o.followUps as Record<string, unknown>[]) : [],
    catalog: Array.isArray(o.catalog) ? (o.catalog as Record<string, unknown>[]) : [],
    quotations: Array.isArray(o.quotations) ? (o.quotations as Record<string, unknown>[]) : [],
    sales: Array.isArray(o.sales) ? (o.sales as Record<string, unknown>[]) : [],
    payments: Array.isArray(o.payments) ? (o.payments as Record<string, unknown>[]) : [],
    activities: Array.isArray(o.activities) ? (o.activities as Record<string, unknown>[]) : [],
    commerceSync:
      o.commerceSync && typeof o.commerceSync === 'object'
        ? { ...base.commerceSync, ...(o.commerceSync as object) }
        : base.commerceSync,
  };
}

export function isCrmStateEmpty(state: CrmWorkspaceState): boolean {
  return (
    state.profile === null &&
    state.customers.length === 0 &&
    state.followUps.length === 0 &&
    state.catalog.length === 0 &&
    state.quotations.length === 0 &&
    state.sales.length === 0 &&
    state.payments.length === 0 &&
    state.activities.length === 0
  );
}