import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { Location } from '../locations/location.entity';
import { MenuOrder, MenuOrderStatus } from '../menu/menu-order.entity';
import { MANAGER_ROLES } from '../members/member-role.enum';
import { MembersService } from '../members/members.service';
import { User } from '../users/user.entity';
import { RestaurantSessionBill } from './entities/restaurant-session-bill.entity';
import { RestaurantTableSessionStatus } from './entities/restaurant-table-session.entity';
import { RestaurantTableSession } from './entities/restaurant-table-session.entity';
import { RestaurantSuiteAccessService } from './restaurant-suite-access.service';

@Injectable()
export class RestaurantBillingService {
  constructor(
    @InjectRepository(RestaurantSessionBill) private readonly bills: Repository<RestaurantSessionBill>,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    private readonly members: MembersService,
    private readonly access: RestaurantSuiteAccessService,
  ) {}

  private async currentOrders(manager: EntityManager, locationId: string, sessionId: string) {
    const session = await manager.findOne(RestaurantTableSession, {
      where: { id: sessionId, locationId, status: RestaurantTableSessionStatus.OPEN },
      ...(manager.connection.options.type === 'mysql'
        ? { lock: { mode: 'pessimistic_write' as const } }
        : {}),
    });
    if (!session) {
      throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Open session not found' });
    }
    const orders = await manager.find(MenuOrder, {
      where: { locationId, tableSessionId: sessionId },
      order: { createdAt: 'ASC', id: 'ASC' },
      ...(manager.connection.options.type === 'mysql'
        ? { lock: { mode: 'pessimistic_write' as const } }
        : {}),
    });
    return orders.filter((order) => order.status !== MenuOrderStatus.CANCELLED);
  }

  private matches(ids: string[], orders: MenuOrder[]) {
    const reviewed = new Set(ids);
    return ids.length === orders.length && orders.every((order) => reviewed.has(order.id));
  }

  private changed() {
    return new ConflictException('Orders changed. Review the latest orders and regenerate the bill.');
  }

  async review(user: User, locationId: string, sessionId: string) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'table_billing');
    return this.bills.manager.transaction(async (manager) => {
      const orders = await this.currentOrders(manager, locationId, sessionId);
      const bill = await manager.findOneBy(RestaurantSessionBill, { locationId, tableSessionId: sessionId });
      const totalInr = orders.reduce((sum, order) => sum + order.totalInr, 0);
      return {
        bill,
        orders: orders.map(({ id, lines, totalInr }) => ({ id, lines, totalInr })),
        totalInr,
        changed: Boolean(bill && (!this.matches(bill.orderIds, orders) || bill.totalInr !== totalInr)),
      };
    });
  }

  async generateSessionBill(
    user: User, locationId: string, sessionId: string, tipInr?: number, reviewedOrderIds?: string[],
  ) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'table_billing');
    return this.bills.manager.transaction(async (manager) => {
      const orders = await this.currentOrders(manager, locationId, sessionId);
      const bills = manager.getRepository(RestaurantSessionBill);
      const bill = await bills.findOneBy({ locationId, tableSessionId: sessionId });
      if (reviewedOrderIds && !this.matches(reviewedOrderIds, orders)) throw this.changed();
      const totalInr = orders.reduce((sum, order) => sum + order.totalInr, 0);
      if (bill) {
        if (bill.status !== 'open') throw new ConflictException('Bill is already settled.');
        if (this.matches(bill.orderIds, orders) && bill.totalInr === totalInr) return bill;
        if (!reviewedOrderIds) throw this.changed();
      }
      if (!orders.length) throw new BadRequestException('No orders to bill');
      const next = bill ?? bills.create({ locationId, tableSessionId: sessionId, status: 'open' });
      next.orderIds = orders.map((order) => order.id);
      next.totalInr = totalInr;
      next.tipInr = tipInr ?? bill?.tipInr ?? 0;
      return bills.save(next);
    });
  }

  async settleBill(user: User, locationId: string, billId: string, reviewedOrderIds?: string[]) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'table_billing');
    return this.bills.manager.transaction(async (manager) => {
      const bills = manager.getRepository(RestaurantSessionBill);
      // Take locks in the same order as generation to avoid a session/bill deadlock.
      const initial = await bills.findOneBy({ id: billId, locationId });
      if (!initial) throw new NotFoundException('Bill not found');
      if (initial.status === 'settled') return initial;
      if (manager.connection.options.type === 'mysql') {
        await manager.findOne(RestaurantTableSession, {
          where: { id: initial.tableSessionId, locationId },
          lock: { mode: 'pessimistic_write' },
        });
      }
      const bill = await bills.findOne({
        where: { id: billId, locationId },
        ...(manager.connection.options.type === 'mysql'
          ? { lock: { mode: 'pessimistic_write' as const } }
          : {}),
      });
      if (!bill) throw new NotFoundException('Bill not found');
      if (bill.status === 'settled') return bill;
      const orders = await this.currentOrders(manager, locationId, bill.tableSessionId);
      if (!this.matches(bill.orderIds, orders) ||
          (reviewedOrderIds && !this.matches(reviewedOrderIds, orders)) ||
          bill.totalInr !== orders.reduce((sum, order) => sum + order.totalInr, 0)) {
        throw this.changed();
      }
      const settledAt = new Date();
      bill.status = 'settled';
      bill.settledAt = settledAt;
      await bills.save(bill);
      await manager.update(MenuOrder,
        { id: In(bill.orderIds), locationId, tableSessionId: bill.tableSessionId },
        { status: MenuOrderStatus.COMPLETED },
      );
      await manager.update(RestaurantTableSession,
        { id: bill.tableSessionId, locationId },
        { status: RestaurantTableSessionStatus.CLOSED, closedAt: settledAt },
      );
      return bill;
    });
  }

  private async assertManager(user: User, locationId: string) {
    const location = await this.locations.findOne({ where: { id: locationId } });
    if (!location) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Location not found',
      });
    }
    await this.members.assertMember(user, location.businessId, MANAGER_ROLES);
  }
}