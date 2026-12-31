import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { Location } from '../locations/location.entity';
import { MenuOrder } from '../menu/menu-order.entity';
import { MANAGER_ROLES, RESTAURANT_FLOOR_ROLES } from '../members/member-role.enum';
import { MembersService } from '../members/members.service';
import { User } from '../users/user.entity';
import { RestaurantKotEvent } from './entities/restaurant-kot-event.entity';
import { RestaurantSuiteAccessService } from './restaurant-suite-access.service';
import { RestaurantTablesService } from './restaurant-tables.service';

@Injectable()
export class RestaurantKotService {
  constructor(
    @InjectRepository(RestaurantKotEvent) private readonly kots: Repository<RestaurantKotEvent>,
    @InjectRepository(MenuOrder) private readonly orders: Repository<MenuOrder>,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    private readonly members: MembersService,
    private readonly access: RestaurantSuiteAccessService,
    private readonly tables: RestaurantTablesService,
  ) {}

  async generateKot(user: User, locationId: string, orderId: string) {
    await this.assertKitchen(user, locationId);
    await this.access.assertModule(locationId, 'kitchen_kot');
    const order = await this.orders.findOne({ where: { id: orderId, locationId } });
    if (!order) {
      throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Order not found' });
    }
    const last = await this.kots.findOne({
      where: { orderId },
      order: { revision: 'DESC' },
    });
    const revision = (last?.revision ?? 0) + 1;
    const existing = await this.kots.findOne({ where: { orderId, revision } });
    if (existing) return existing;

    let tableLabel: string | null = null;
    if (order.restaurantTableId) {
      try {
        const t = await this.tables.requireTable(locationId, order.restaurantTableId);
        tableLabel = t.label;
      } catch {
        tableLabel = null;
      }
    }
    const kotRef = `KOT-${order.id.slice(0, 8).toUpperCase()}-${revision}`;
    const payload = {
      orderId: order.id,
      tableLabel,
      lines: order.lines,
      note: order.note,
      createdAt: order.createdAt.toISOString(),
    };
    const row = this.kots.create({
      locationId,
      orderId,
      revision,
      kotRef,
      payload,
    });
    return this.kots.save(row);
  }

  async listForKitchen(user: User, locationId: string) {
    await this.assertKitchen(user, locationId);
    await this.access.assertModule(locationId, 'kitchen_kot');
    const orders = await this.orders.find({
      where: { locationId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return orders;
  }

  private async assertKitchen(user: User, locationId: string) {
    const location = await this.locations.findOne({ where: { id: locationId } });
    if (!location) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Location not found',
      });
    }
    await this.members.assertMember(user, location.businessId, [
      ...MANAGER_ROLES,
      ...RESTAURANT_FLOOR_ROLES,
    ]);
  }
}