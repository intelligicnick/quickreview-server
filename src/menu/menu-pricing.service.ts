import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { MenuOrderLineDto } from './dto/menu-order.dto';
import { MenuOrderLineExtraRecord, MenuOrderLineRecord } from './menu-order.entity';
import { MenuCombo } from './menu-combo.entity';
import { comboPriceFromSubtotal } from './menu-combo.util';
import { MenuService } from './menu.service';

@Injectable()
export class MenuPricingService {
  constructor(
    private readonly menu: MenuService,
    @InjectRepository(MenuCombo) private readonly combos: Repository<MenuCombo>,
  ) {}

  async validateAndPriceLines(
    locationId: string,
    lines: MenuOrderLineDto[],
  ): Promise<{ lines: MenuOrderLineRecord[]; totalInr: number }> {
    const catalog = await this.menu.exportCatalogItems(locationId);
    const comboIds = [
      ...new Set(lines.map((l) => l.comboId).filter((id): id is string => Boolean(id))),
    ];
    const comboMap = new Map<string, MenuCombo>();
    if (comboIds.length) {
      const rows = await this.combos.find({ where: comboIds.map((id) => ({ id, locationId })) });
      for (const c of rows) comboMap.set(c.id, c);
    }

    const priced: MenuOrderLineRecord[] = [];
    let totalInr = 0;

    for (const line of lines) {
      if (line.comboId) {
        const combo = comboMap.get(line.comboId);
        if (!combo || !combo.isAvailable) {
          throw new BadRequestException({
            code: ERROR_CODES.VALIDATION_ERROR,
            message: 'Combo is not available',
          });
        }
        let subtotal = 0;
        for (const ref of combo.lines) {
          const item = catalog.get(ref.itemId);
          if (!item?.isAvailable) {
            throw new BadRequestException({
              code: ERROR_CODES.VALIDATION_ERROR,
              message: 'An item in this combo is unavailable',
            });
          }
          const unit = this.unitPrice(item, ref.variantId);
          subtotal += unit;
        }
        const comboPrice = comboPriceFromSubtotal(
          subtotal,
          combo.discountType,
          combo.discountValue,
        );
        const priceInr = comboPrice * line.qty;
        totalInr += priceInr;
        priced.push({
          itemId: line.itemId,
          variantId: line.variantId ?? null,
          variantLabel: line.variantLabel?.trim() || combo.name,
          name: combo.name,
          priceInr: comboPrice,
          qty: line.qty,
          comboId: combo.id,
          comboDetail: line.comboDetail?.trim() || null,
          prepInstructions: line.prepInstructions?.trim() || null,
        });
        continue;
      }

      const item = catalog.get(line.itemId);
      if (!item) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Invalid menu item',
        });
      }
      if (!item.isAvailable) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: `${item.name} is not available`,
        });
      }
      let unit = this.unitPrice(item, line.variantId ?? null);
      const extras = this.resolveLineExtras(item, line.extraIds ?? []);
      unit += extras.reduce((sum, row) => sum + row.priceInr, 0);
      if (unit <= 0) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: `No price for ${item.name}`,
        });
      }
      totalInr += unit * line.qty;
      priced.push({
        itemId: line.itemId,
        variantId: line.variantId ?? null,
        variantLabel: line.variantLabel?.trim() || null,
        name: item.name,
        priceInr: unit,
        qty: line.qty,
        comboId: null,
        comboDetail: null,
        prepInstructions: line.prepInstructions?.trim() || null,
        extras: extras.length ? extras : undefined,
      });
    }

    if (totalInr <= 0) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Order total must be greater than zero',
      });
    }

    return { lines: priced, totalInr };
  }

  private resolveLineExtras(
    item: { extras?: { id: string; name: string; priceInr: number }[] },
    extraIds: string[],
  ): MenuOrderLineExtraRecord[] {
    if (!extraIds.length) return [];
    const byId = new Map((item.extras ?? []).map((row) => [row.id, row]));
    const seen = new Set<string>();
    const snapshots: MenuOrderLineExtraRecord[] = [];
    for (const id of extraIds) {
      if (seen.has(id)) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Duplicate customize option on a line',
        });
      }
      seen.add(id);
      const match = byId.get(id);
      if (!match) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Invalid customize option',
        });
      }
      snapshots.push({ id: match.id, name: match.name, priceInr: match.priceInr });
    }
    return snapshots;
  }

  private unitPrice(
    item: {
      priceInr: number | null;
      displayPriceInr?: number | null;
      variantPrices?: { variantId: string; priceInr: number }[];
    },
    variantId: string | null,
  ): number {
    if (variantId && item.variantPrices?.length) {
      const match = item.variantPrices.find((v) => v.variantId === variantId);
      if (match) return match.priceInr;
    }
    if (item.displayPriceInr != null) return item.displayPriceInr;
    if (item.priceInr != null) return item.priceInr;
    return 0;
  }
}