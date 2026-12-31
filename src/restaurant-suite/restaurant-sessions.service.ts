import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { Location } from '../locations/location.entity';
import { MANAGER_ROLES, RESTAURANT_FLOOR_ROLES } from '../members/member-role.enum';
import { MembersService } from '../members/members.service';
import { User } from '../users/user.entity';
import {
  RestaurantTableSession,
  RestaurantTableSessionStatus,
} from './entities/restaurant-table-session.entity';
import { RestaurantSuiteAccessService } from './restaurant-suite-access.service';
import { RestaurantTable } from './entities/restaurant-table.entity';

@Injectable()
export class RestaurantSessionsService {
  constructor(
    @InjectRepository(RestaurantTableSession)
    private readonly sessions: Repository<RestaurantTableSession>,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    private readonly members: MembersService,
    private readonly access: RestaurantSuiteAccessService,
  ) {}

  async getOpenSession(locationId: string, tableId: string) {
    return this.sessions.findOne({
      where: {
        locationId,
        tableId,
        status: RestaurantTableSessionStatus.OPEN,
      },
    });
  }

  async openSession(
    user: User | null,
    locationId: string,
    tableId: string,
    opts?: { guestCount?: number; waiterMemberId?: string | null },
  ) {
    if (user) await this.assertFloor(user, locationId);
    await this.access.assertModule(locationId, 'table_qr');
    return this.sessions.manager.transaction(async (manager) => {
      // Serialize first orders and help requests even when no session row exists yet.
      const table = await manager.findOne(RestaurantTable, {
        where: { id: tableId, locationId, archivedAt: IsNull() },
        ...(manager.connection.options.type === 'mysql'
          ? { lock: { mode: 'pessimistic_write' as const } }
          : {}),
      });
      if (!table) throw new NotFoundException('Table not found');
      const sessions = manager.getRepository(RestaurantTableSession);
      const existing = await sessions.findOneBy({
        locationId, tableId, status: RestaurantTableSessionStatus.OPEN,
      });
      if (existing) return existing;
      return sessions.save(sessions.create({
        locationId,
        tableId,
        status: RestaurantTableSessionStatus.OPEN,
        guestCount: opts?.guestCount ?? null,
        waiterMemberId: opts?.waiterMemberId ?? null,
        openedAt: new Date(),
      }));
    });
  }

  async ensureSessionForGuestOrder(
    locationId: string,
    tableId: string,
    waiterMemberId: string | null,
  ) {
    const config = await this.access.getSuiteConfigForLocation(locationId);
    if (!config) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Restaurant ordering is not available',
      });
    }
    const mode = config.settings.sessionMode ?? 'auto_on_order';
    if (mode === 'manager') {
      const open = await this.getOpenSession(locationId, tableId);
      if (!open) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Table session must be opened by staff before ordering',
        });
      }
      return open;
    }
    return this.openSession(null, locationId, tableId, { waiterMemberId });
  }

  async closeSession(user: User, locationId: string, sessionId: string) {
    await this.assertFloor(user, locationId);
    await this.access.assertModule(locationId, 'table_qr');
    const session = await this.sessions.findOne({
      where: { id: sessionId, locationId },
    });
    if (!session) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Session not found',
      });
    }
    session.status = RestaurantTableSessionStatus.CLOSED;
    session.closedAt = new Date();
    return this.sessions.save(session);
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