import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { CrmService } from '../crm/crm.service';
import { Location } from '../locations/location.entity';
import { MANAGER_ROLES } from '../members/member-role.enum';
import { MembersService } from '../members/members.service';
import { User } from '../users/user.entity';
import {
  CreatePublicMenuOrderDto,
  MenuOrderLineDto,
  UpdateMenuOrderStatusDto,
} from './dto/menu-order.dto';
import { applyMenuOrderSaleHandoff } from './menu-order-crm';
import {
  MenuOrder,
  MenuOrderLineRecord,
  MenuOrderStatus,
} from './menu-order.entity';

function serializeOrder(order: MenuOrder) {
  return {
    id: order.id,
    locationId: order.locationId,
    status: order.status,
    guestMobile: order.guestMobile,
    note: order.note,
    totalInr: order.totalInr,
    lines: order.lines,
    crmQuotationId: order.crmQuotationId,
    crmSaleId: order.crmSaleId,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

function totalFromLines(lines: MenuOrderLineDto[]): number {
  return lines.reduce((sum, line) => sum + line.priceInr * line.qty, 0);
}

function normalizeLines(lines: MenuOrderLineDto[]): MenuOrderLineRecord[] {
  return lines.map((line) => ({
    itemId: line.itemId,
    variantId: line.variantId ?? null,
    variantLabel: line.variantLabel?.trim() || null,
    name: line.name.trim(),
    priceInr: line.priceInr,
    qty: line.qty,
    comboId: line.comboId ?? null,
    comboDetail: line.comboDetail?.trim() || null,
  }));
}

@Injectable()
export class MenuOrderService {
  constructor(
    @InjectRepository(MenuOrder) private readonly orders: Repository<MenuOrder>,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    private readonly members: MembersService,
    private readonly crm: CrmService,
  ) {}

  async createPublicOrder(slug: string, dto: CreatePublicMenuOrderDto) {
    const location = await this.locations.findOne({ where: { slug } });
    if (!location) {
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
    const lines = normalizeLines(dto.lines);
    const totalInr = totalFromLines(dto.lines);
    if (totalInr <= 0) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Order total must be greater than zero',
      });
    }
    const order = this.orders.create({
      locationId: location.id,
      status: MenuOrderStatus.NEW,
      guestMobile: dto.guestMobile?.trim() || null,
      note: dto.note?.trim() || null,
      totalInr,
      lines,
    });
    await this.orders.save(order);
    return serializeOrder(order);
  }

  async listForLocation(user: User, locationId: string, limit = 50) {
    await this.assertManager(user, locationId);
    const rows = await this.orders.find({
      where: { locationId },
      order: { createdAt: 'DESC' },
      take: Math.min(Math.max(limit, 1), 100),
    });
    return rows.map(serializeOrder);
  }

  async updateStatus(
    user: User,
    locationId: string,
    orderId: string,
    dto: UpdateMenuOrderStatusDto,
  ) {
    await this.assertManager(user, locationId);
    const order = await this.orders.findOne({
      where: { id: orderId, locationId },
    });
    if (!order) {
      throw this.orderNotFound();
    }
    order.status = dto.status;
    await this.orders.save(order);
    return serializeOrder(order);
  }

  async createCrmSaleFromOrder(user: User, locationId: string, orderId: string) {
    await this.assertManager(user, locationId);
    const location = await this.locations.findOne({ where: { id: locationId } });
    if (!location?.businessId) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Location has no business',
      });
    }
    const order = await this.orders.findOne({
      where: { id: orderId, locationId },
    });
    if (!order) {
      throw this.orderNotFound();
    }
    if (order.crmSaleId) {
      return {
        saleId: order.crmSaleId,
        customerId: null as string | null,
        reused: true,
      };
    }
    const state = await this.crm.getState(user, location.businessId);
    const { saleId, customerId } = applyMenuOrderSaleHandoff(
      state,
      order,
      location.name,
    );
    await this.crm.replaceState(user, location.businessId, state);
    order.crmSaleId = saleId;
    await this.orders.save(order);
    return { saleId, customerId, reused: false };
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

  private orderNotFound(): NotFoundException {
    return new NotFoundException({
      code: ERROR_CODES.NOT_FOUND,
      message: 'Order not found',
    });
  }

  async countNewForLocation(locationId: string): Promise<number> {
    return this.orders.count({
      where: { locationId, status: MenuOrderStatus.NEW },
    });
  }
}