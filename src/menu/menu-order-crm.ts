import { randomUUID } from 'node:crypto';
import type { CrmWorkspaceState } from '../crm/crm.types';
import { MenuOrderSource, type MenuOrder, type MenuOrderLineRecord } from './menu-order.entity';

export const COUNTER_SALE_CRM_CUSTOMER_NAME = 'Counter sale';

function nowIso(): string {
  return new Date().toISOString();
}

function findCustomerByMobile(state: CrmWorkspaceState, mobile: string) {
  const normalized = mobile.replace(/\D/g, '');
  return state.customers.find((c) => {
    const m = String(c.mobile ?? '').replace(/\D/g, '');
    return m.length > 0 && m === normalized;
  });
}

function ensureCustomer(
  state: CrmWorkspaceState,
  mobile: string,
  fallbackName: string,
  preferredName?: string,
): Record<string, unknown> {
  const existing = findCustomerByMobile(state, mobile);
  if (existing) {
    if (preferredName?.trim()) {
      existing.name = preferredName.trim();
      existing.updatedAt = nowIso();
    }
    return existing;
  }
  const customer = {
    id: randomUUID(),
    name: fallbackName,
    mobile: mobile.trim(),
    status: 'new',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  state.customers.unshift(customer);
  return customer;
}

function findOpenSale(state: CrmWorkspaceState, customerId: string) {
  return state.sales.find(
    (s) =>
      s.customerId === customerId &&
      s.stage !== 'won' &&
      s.stage !== 'lost',
  );
}

function ensureDeal(state: CrmWorkspaceState, customerId: string, title: string) {
  const existing = findOpenSale(state, customerId);
  if (existing) return existing;
  const sale = {
    id: randomUUID(),
    customerId,
    title,
    amount: 0,
    received: 0,
    stage: 'new',
    createdAt: nowIso(),
  };
  state.sales.unshift(sale);
  return sale;
}

function saleTitleFromOrder(lines: MenuOrderLineRecord[]): string {
  if (lines.length === 0) return 'Menu order';
  if (lines.length === 1) return lines[0].name;
  if (lines.length === 2) return `${lines[0].name}, ${lines[1].name}`;
  return `${lines[0].name} +${lines.length - 1} more`;
}

/** Create a CRM sale (deal) from a menu order; mutates state in place. */
export function applyMenuOrderSaleHandoff(
  state: CrmWorkspaceState,
  order: MenuOrder,
  locationName: string,
): { saleId: string; customerId: string } {
  const guestMobile = order.guestMobile?.trim() || '';
  const guestName = order.guestName?.trim() || '';
  const merchantCounter = order.orderSource === MenuOrderSource.MERCHANT;
  const defaultWalkIn = merchantCounter ? COUNTER_SALE_CRM_CUSTOMER_NAME : `Walk-in · ${locationName}`;
  const nameWithoutMobile = guestName || defaultWalkIn;
  const customer = guestMobile
  ? ensureCustomer(
      state,
      guestMobile,
      merchantCounter ? COUNTER_SALE_CRM_CUSTOMER_NAME : `Guest · ${guestMobile}`,
      guestName || (merchantCounter ? COUNTER_SALE_CRM_CUSTOMER_NAME : undefined),
    )
    : {
        id: randomUUID(),
        name: nameWithoutMobile,
        mobile: '',
        status: 'new',
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
  if (!guestMobile) {
    state.customers.unshift(customer);
  }

  const customerId = String(customer.id);
  const title = saleTitleFromOrder(order.lines);
  const deal = ensureDeal(state, customerId, title);
  deal.title = title;
  deal.amount = order.totalInr;
  deal.stage = 'interested';
  customer.status = 'interested';
  customer.updatedAt = nowIso();

  const saleId = String(deal.id);
  state.activities.unshift({
    id: randomUUID(),
    customerId,
    kind: 'sale',
    title: `Sale from menu order · ₹${order.totalInr.toLocaleString('en-IN')}`,
    detail: order.note ?? undefined,
    amount: order.totalInr,
    createdAt: nowIso(),
    meta: { menuOrderId: order.id, saleId },
  });

  return { saleId, customerId };
}