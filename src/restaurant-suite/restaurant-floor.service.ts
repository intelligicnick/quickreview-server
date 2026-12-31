import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { MenuOrder, MenuOrderStatus } from '../menu/menu-order.entity';
import { User } from '../users/user.entity';
import { RestaurantTableSessionStatus } from './entities/restaurant-table-session.entity';
import { RestaurantTableSession } from './entities/restaurant-table-session.entity';
import { RestaurantTable } from './entities/restaurant-table.entity';
import { RestaurantSuiteAccessService } from './restaurant-suite-access.service';
import { RestaurantTablesService } from './restaurant-tables.service';
import { Location } from '../locations/location.entity';
import { MANAGER_ROLES, RESTAURANT_FLOOR_ROLES } from '../members/member-role.enum';
import { MembersService } from '../members/members.service';
import { NotFoundException } from '@nestjs/common';
import { ERROR_CODES } from '../common/constants';

@Injectable()
export class RestaurantFloorService {
  constructor(
    @InjectRepository(RestaurantTable) private readonly tables: Repository<RestaurantTable>,
    @InjectRepository(RestaurantTableSession)
    private readonly sessions: Repository<RestaurantTableSession>,
    @InjectRepository(MenuOrder) private readonly orders: Repository<MenuOrder>,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    private readonly members: MembersService,
    private readonly access: RestaurantSuiteAccessService,
    private readonly tablesService: RestaurantTablesService,
  ) {}

  async liveDashboard(user: User, locationId: string) {
    await this.assertFloor(user, locationId);
    const suite = await this.access.assertModule(locationId, 'table_qr');
    const tableRows = await this.tables.find({
      where: { locationId, archivedAt: IsNull() },
      order: { label: 'ASC' },
    });
    const openSessions = await this.sessions.find({
      where: { locationId, status: RestaurantTableSessionStatus.OPEN },
    });
    const sessionByTable = new Map(openSessions.map((s) => [s.tableId, s]));
    const sessionIds = openSessions.map((s) => s.id);
    const orders =
      sessionIds.length > 0
        ? await this.orders.find({
            where: { locationId, tableSessionId: In(sessionIds) },
          })
        : [];
    const ordersBySession = new Map<string, MenuOrder[]>();
    for (const o of orders) {
      if (!o.tableSessionId) continue;
      const bucket = ordersBySession.get(o.tableSessionId) ?? [];
      bucket.push(o);
      ordersBySession.set(o.tableSessionId, bucket);
    }
    return tableRows.map((table) => {
      const session = sessionByTable.get(table.id);
      const sessionOrders = session ? ordersBySession.get(session.id) ?? [] : [];
      const billInr = sessionOrders.reduce((s, o) => {
        if (o.status === MenuOrderStatus.CANCELLED) return s;
        return s + o.totalInr;
      }, 0);
      const status = this.deriveStatus(session, sessionOrders);
      return {
        ...this.tablesService.serializeTable(table),
        floorStatus: status,
        billingEnabled: Boolean(suite.modules.table_billing),
        sessionId: session?.id ?? null,
        occupancyMinutes: session
          ? Math.floor((Date.now() - session.openedAt.getTime()) / 60_000)
          : 0,
        activeOrderCount: sessionOrders.filter(
          (o) => o.status !== MenuOrderStatus.COMPLETED && o.status !== MenuOrderStatus.CANCELLED,
        ).length,
        billInr,
      };
    });
  }

  private deriveStatus(session: RestaurantTableSession | undefined, orders: MenuOrder[]): string {
    if (!session) return 'available';
    const active = orders.filter(
      (o) => o.status !== MenuOrderStatus.COMPLETED && o.status !== MenuOrderStatus.CANCELLED,
    );
    if (active.length === 0) return 'occupied';
    if (active.some((o) => o.status === MenuOrderStatus.NEW)) return 'order_received';
    if (active.some((o) => o.status === MenuOrderStatus.ACCEPTED)) return 'preparing';
    if (active.some((o) => o.status === MenuOrderStatus.READY)) return 'ready_to_serve';
    return 'occupied';
  }

  private async assertFloor(user: User, locationId: string) {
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