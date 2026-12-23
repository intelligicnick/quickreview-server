import type { MenuComboDiscountType } from './menu-combo.entity';

export function comboPriceFromSubtotal(
  subtotalInr: number,
  discountType: MenuComboDiscountType,
  discountValue: number,
): number {
  const sub = Math.max(0, Math.round(subtotalInr));
  if (discountType === 'percent') {
    const pct = Math.min(100, Math.max(0, discountValue));
    return Math.max(0, Math.round(sub * (1 - pct / 100)));
  }
  return Math.max(0, sub - Math.round(discountValue));
}

if (process.env.NODE_ENV === 'test' || process.env.MENU_COMBO_SELF_CHECK === '1') {
  if (comboPriceFromSubtotal(200, 'percent', 10) !== 180) throw new Error('combo percent self-check');
  if (comboPriceFromSubtotal(200, 'inr', 50) !== 150) throw new Error('combo inr self-check');
}