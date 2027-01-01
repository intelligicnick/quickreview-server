import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { RestaurantTableSession, RestaurantTableSessionStatus } from '../restaurant-suite/entities/restaurant-table-session.entity';
import { Location } from '../locations/location.entity';
import { locationHoursStatus } from '../locations/location-hours.util';
import { LocationStatus } from '../locations/location-status.enum';
import { CreatePublicMenuOrderDto } from './dto/menu-order.dto';
import { MenuPricingService } from './menu-pricing.service';
import {
  MenuOrder,
  MenuOrderApprovalStatus,
  MenuOrderSource,
  MenuOrderStatus,
} from './menu-order.entity';

export type MenuOrderPlacementExtras = {
  restaurantTableId?: string | null;
  tableSessionId?: string | null;
  orderSource?: MenuOrderSource | null;
  assignedWaiterMemberId?: string | null;
  createdByMemberId?: string | null;
  guestSessionKey?: string | null;
  approvalStatus?: MenuOrderApprovalStatus;
};

function extraIdsKey(ids: string[] | undefined): string {
  return [...(ids ?? [])].sort().join(',');
}

function lineExtraIdsKey(line: { extras?: { id: string }[] }): string {
  return extraIdsKey(line.extras?.map((row) => row.id));
}

function serializeOrder(order: MenuOrder) {
  return {
    id: order.id,
    locationId: order.locationId,
    status: order.status,
    guestMobile: order.guestMobile,
    guestName: order.guestName,
    note: order.note,
    totalInr: order.totalInr,
    lines: order.lines,
    crmQuotationId: order.crmQuotationId,
    crmSaleId: order.crmSaleId,
    restaurantTableId: order.restaurantTableId,
    tableSessionId: order.tableSessionId,
    orderSource: order.orderSource,
    approvalStatus: order.approvalStatus,
    fulfillmentType: order.fulfillmentType,
    tableLabel: order.tableLabel,
    deliveryAddress: order.deliveryAddress,
    orderNumber: order.orderNumber,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

@Injectable()
export class MenuOrderPlacementService {
  constructor(
    @InjectRepository(MenuOrder) private readonly orders: Repository<MenuOrder>,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    private readonly pricing: MenuPricingService,
  ) {}

  async placeBySlug(
    slug: string,
    dto: CreatePublicMenuOrderDto,
    extras: MenuOrderPlacementExtras = {},
  ) {
    const location = await this.locations.findOne({ where: { slug } });
    if (!location || location.status !== LocationStatus.ACTIVE) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Menu not found',
      });
    }
    if (!location.menuCartEnabled) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Ordering is not enabled for this menu',
      });
    }
    const hours = locationHoursStatus(location.opensAt, location.closesAt);
    if (hours.configured && !hours.openNow) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'This shop is closed right now. You can browse the menu and order when they open.',
      });
    }
    return this.place(location.id, dto, extras, location);
  }

  async place(
    locationId: string,
    dto: CreatePublicMenuOrderDto,
    extras: MenuOrderPlacementExtras = {},
    locationForHours?: Location | null,
  ) {
    const idem = dto.idempotencyKey?.trim();
    const guestHash = extras.guestSessionKey
      ? createHash('sha256').update(extras.guestSessionKey).digest('hex')
      : null;

    // The existing unique index is global. Never replay another location or session's order.
    const replay = (existing: MenuOrder) => {
      if (existing.locationId !== locationId ||
          existing.restaurantTableId !== (extras.restaurantTableId ?? null) ||
          existing.tableSessionId !== (extras.tableSessionId ?? null) ||
          existing.createdByMemberId !== (extras.createdByMemberId ?? null) ||
          existing.guestSessionKeyHash !== guestHash ||
          existing.guestMobile !== (dto.guestMobile?.trim() || null) ||
          existing.guestName !== (dto.guestName?.trim() || null) ||
          existing.note !== (dto.note?.trim() || null) ||
          existing.fulfillmentType !== (dto.fulfillmentType ?? null) ||
          existing.tableLabel !== (dto.tableLabel?.trim() || null) ||
          existing.deliveryAddress !== (dto.deliveryAddress?.trim() || null) ||
          existing.lines.length !== dto.lines.length ||
          existing.lines.some((line, i) => {
            const input = dto.lines[i];
            return line.itemId !== input.itemId || line.qty !== input.qty ||
              (line.variantId ?? null) !== (input.variantId ?? null) ||
              (line.comboId ?? null) !== (input.comboId ?? null) ||
              (line.prepInstructions ?? '') !== (input.prepInstructions?.trim() ?? '') ||
              lineExtraIdsKey(line) !== extraIdsKey(input.extraIds);
          })) {
        throw new ConflictException('Order details changed. Check your order before retrying.');
      }
      return serializeOrder(existing);
    };
    if (idem) {
      const existing = await this.orders.findOne({ where: { idempotencyKey: idem } });
      if (existing) return replay(existing);
    }

    const location =
      locationForHours ??
      (await this.locations.findOne({ where: { id: locationId } }));
    if (location) {
      const hours = locationHoursStatus(location.opensAt, location.closesAt);
      if (hours.configured && !hours.openNow && !extras.createdByMemberId) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'This shop is closed right now. You can browse the menu and order when they open.',
        });
      }
    }

    if (dto.fulfillmentType === 'delivery' && !extras.createdByMemberId) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Delivery is not available yet. Choose dine in or takeaway.',
      });
    }

    const { lines, totalInr } = await this.pricing.validateAndPriceLines(locationId, dto.lines);
    const order = this.orders.create({
      locationId,
      status: MenuOrderStatus.NEW,
      guestMobile: dto.guestMobile?.trim() || null,
      guestName: dto.guestName?.trim() || null,
      note: dto.note?.trim() || null,
      totalInr,
      lines,
      restaurantTableId: extras.restaurantTableId ?? null,
      tableSessionId: extras.tableSessionId ?? null,
      orderSource: extras.orderSource ?? null,
      assignedWaiterMemberId: extras.assignedWaiterMemberId ?? null,
      createdByMemberId: extras.createdByMemberId ?? null,
      guestSessionKeyHash: guestHash,
      approvalStatus: extras.approvalStatus ?? MenuOrderApprovalStatus.NONE,
      idempotencyKey: idem || null,
      fulfillmentType: dto.fulfillmentType ?? null,
      tableLabel: dto.tableLabel?.trim() || null,
      deliveryAddress: dto.deliveryAddress?.trim() || null,
    });

    try {
      if (extras.tableSessionId) {
        const id = extras.tableSessionId;
        await this.orders.manager.transaction(async (manager) => {
          // Serialize placement with bill settlement on the same open session.
          const session = await manager.findOne(RestaurantTableSession, {
            where: { id, locationId, status: RestaurantTableSessionStatus.OPEN },
            ...(manager.connection.options.type === 'mysql'
              ? { lock: { mode: 'pessimistic_write' as const } }
              : {}),
          });
          if (!session) throw new ConflictException('This table session has closed.');
          order.orderNumber = await manager.count(MenuOrder, { where: { locationId } }) + 1;
          await manager.save(order);
        });
      } else {
        order.orderNumber = await this.orders.count({ where: { locationId } }) + 1;
        await this.orders.save(order);
      }
    } catch (err) {
      if (idem && this.isDuplicate(err)) {
        const again = await this.orders.findOne({ where: { idempotencyKey: idem } });
        if (again) return replay(again);
      }
      throw err;
    }
    return serializeOrder(order);
  }

  private isDuplicate(err: unknown): boolean {
    const code = (err as { code?: string })?.code;
    return code === 'ER_DUP_ENTRY' || code === '23505' || code === 'SQLITE_CONSTRAINT_UNIQUE';
  }
}