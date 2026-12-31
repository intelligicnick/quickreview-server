import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { Location } from '../locations/location.entity';
import { MANAGER_ROLES } from '../members/member-role.enum';
import { MembersService } from '../members/members.service';
import { User } from '../users/user.entity';
import { CreateMenuComboDto, UpdateMenuComboDto } from './dto/menu-combo.dto';
import { MenuCombo, type MenuComboLineRef } from './menu-combo.entity';
import { comboPriceFromSubtotal } from './menu-combo.util';
import { lockMenuItems } from './menu-write';
import { MenuService } from './menu.service';

type CatalogItem = {
  id: string;
  name: string;
  isAvailable: boolean;
  priceInr: number | null;
  displayPriceInr?: number | null;
  variantPrices?: { variantId: string; priceInr: number }[];
  priceVariants?: { id: string; name: string }[];
  imageUrl?: string | null;
  imageUrls?: string[];
};

type ResolvedLine = {
  itemId: string;
  variantId: string | null;
  name: string;
  variantLabel: string | null;
  unitPriceInr: number;
  imageUrl: string | null;
};

function primaryItemImage(item: CatalogItem): string | null {
  return item.imageUrls?.[0] ?? item.imageUrl ?? null;
}

export type SerializedMenuCombo = {
  id: string;
  name: string;
  description: string | null;
  lines: ResolvedLine[];
  subtotalInr: number;
  discountType: 'percent' | 'inr';
  discountValue: number;
  comboPriceInr: number;
  savingsInr: number;
  isAvailable: boolean;
  sortOrder: number;
};

@Injectable()
export class MenuComboService {
  constructor(
    @InjectRepository(MenuCombo) private readonly combos: Repository<MenuCombo>,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    private readonly members: MembersService,
    private readonly menu: MenuService,
  ) {}

  async listForLocation(locationId: string, opts?: {
    availableOnly?: boolean;
    unresolved?: { id: string; name: string; reason: string }[];
  }): Promise<SerializedMenuCombo[]> {
    const rows = await this.combos.find({
      where: { locationId },
      order: { sortOrder: 'ASC', createdAt: 'ASC' },
    });
    const catalog = await this.menu.comboCatalog(locationId, rows.flatMap((row) => row.lines));
    const out: SerializedMenuCombo[] = [];
    for (const row of rows) {
      try {
        const serialized = this.serializeCombo(row, catalog);
        if (opts?.availableOnly && (!row.isAvailable || serialized.lines.length < 2)) continue;
        out.push(serialized);
      } catch (error) {
        if (opts?.unresolved && !(error instanceof BadRequestException)) throw error;
        if (error instanceof BadRequestException) {
          opts?.unresolved?.push({ id: row.id, name: row.name, reason: error.message });
        }
      }
    }
    return out;
  }

  async create(user: User, locationId: string, dto: CreateMenuComboDto) {
    await this.assertManager(user, locationId);
    const lines = this.normalizeLines(dto.lines);
    const catalog = await this.menu.comboCatalog(locationId, lines);
    this.validateResolvable(lines, catalog);
    const row = this.combos.create({
      locationId,
      name: dto.name.trim(),
      description: dto.description?.trim() || null,
      lines,
      discountType: dto.discountType,
      discountValue: dto.discountValue,
      isAvailable: dto.isAvailable ?? true,
      sortOrder: await this.nextSortOrder(locationId),
    });
    await this.saveWithItems(row);
    return this.serializeCombo(row, catalog);
  }

  async update(user: User, locationId: string, comboId: string, dto: UpdateMenuComboDto) {
    await this.assertManager(user, locationId);
    const row = await this.combos.findOne({ where: { id: comboId, locationId } });
    if (!row) throw this.notFound('Combo not found');
    if (dto.name !== undefined) row.name = dto.name.trim();
    if (dto.description !== undefined) row.description = dto.description?.trim() || null;
    if (dto.lines !== undefined) row.lines = this.normalizeLines(dto.lines);
    const catalog = await this.menu.comboCatalog(locationId, row.lines);
    if (dto.lines !== undefined) this.validateResolvable(row.lines, catalog);
    if (dto.discountType !== undefined) row.discountType = dto.discountType;
    if (dto.discountValue !== undefined) row.discountValue = dto.discountValue;
    if (dto.isAvailable !== undefined) row.isAvailable = dto.isAvailable;
    await this.saveWithItems(row);
    return this.serializeCombo(row, catalog);
  }

  private saveWithItems(row: MenuCombo) {
    return this.combos.manager.transaction(async (manager) => {
      await lockMenuItems(manager, row.locationId, row.lines.map((line) => line.itemId));
      await manager.save(row);
    });
  }

  async remove(user: User, locationId: string, comboId: string) {
    await this.assertManager(user, locationId);
    const row = await this.combos.findOne({ where: { id: comboId, locationId } });
    if (!row) throw this.notFound('Combo not found');
    await this.combos.remove(row);
    return { deleted: true };
  }

  private normalizeLines(
    lines: { itemId: string; variantId?: string | null }[],
  ): MenuComboLineRef[] {
    if (lines.length < 2 || lines.length > 12) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Add between 2 and 12 items in the bundle',
      });
    }
    const seen = new Set<string>();
    for (const line of lines) {
      const key = line.variantId
        ? `${line.itemId}:${line.variantId}`
        : line.itemId;
      if (seen.has(key)) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Each item can only appear once in the bundle',
        });
      }
      seen.add(key);
    }
    return lines.map((line) => ({
      itemId: line.itemId,
      variantId: line.variantId ?? null,
    }));
  }

  private validateResolvable(lines: MenuComboLineRef[], catalog: Map<string, CatalogItem>) {
    for (const line of lines) {
      this.resolveLine(line, catalog);
    }
  }

  private resolveLine(ref: MenuComboLineRef, catalog: Map<string, CatalogItem>): ResolvedLine {
    const item = catalog.get(ref.itemId);
    if (!item) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'One or more dishes in the combo are missing',
      });
    }
    if (!item.isAvailable) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: `${item.name} is not available`,
      });
    }
    const variants = item.variantPrices ?? [];
    const multi = variants.length > 1;
    if (multi && !ref.variantId) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: `Pick a size/variant for ${item.name}`,
      });
    }
    let unitPriceInr: number;
    let variantLabel: string | null = null;
    if (ref.variantId) {
      const row = variants.find((v) => v.variantId === ref.variantId);
      if (!row) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: `Invalid variant for ${item.name}`,
        });
      }
      unitPriceInr = row.priceInr;
      variantLabel =
        item.priceVariants?.find((v) => v.id === ref.variantId)?.name ?? null;
    } else {
      const price = item.displayPriceInr ?? item.priceInr;
      if (price == null) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: `${item.name} has no price`,
        });
      }
      unitPriceInr = price;
    }
    return {
      itemId: ref.itemId,
      variantId: ref.variantId,
      name: item.name,
      variantLabel,
      unitPriceInr,
      imageUrl: primaryItemImage(item),
    };
  }

  private serializeCombo(row: MenuCombo, catalog: Map<string, CatalogItem>): SerializedMenuCombo {
    const lines = row.lines.map((ref) => this.resolveLine(ref, catalog));
    const subtotalInr = lines.reduce((sum, line) => sum + line.unitPriceInr, 0);
    const comboPriceInr = comboPriceFromSubtotal(
      subtotalInr,
      row.discountType,
      row.discountValue,
    );
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      lines,
      subtotalInr,
      discountType: row.discountType,
      discountValue: row.discountValue,
      comboPriceInr,
      savingsInr: Math.max(0, subtotalInr - comboPriceInr),
      isAvailable: row.isAvailable,
      sortOrder: row.sortOrder,
    };
  }

  private async nextSortOrder(locationId: string): Promise<number> {
    const max = await this.combos.findOne({
      where: { locationId },
      order: { sortOrder: 'DESC' },
    });
    return (max?.sortOrder ?? 0) + 1;
  }

  private async assertManager(user: User, locationId: string): Promise<void> {
    const location = await this.locations.findOne({ where: { id: locationId } });
    if (!location) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Location not found',
      });
    }
    await this.members.assertMember(user, location.businessId, MANAGER_ROLES);
  }

  private notFound(message: string): NotFoundException {
    return new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message });
  }
}