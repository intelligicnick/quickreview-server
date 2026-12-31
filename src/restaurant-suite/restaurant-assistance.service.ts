import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { Location } from '../locations/location.entity';
import { MANAGER_ROLES, RESTAURANT_FLOOR_ROLES } from '../members/member-role.enum';
import { MembersService } from '../members/members.service';
import { User } from '../users/user.entity';
import {
  RestaurantServiceRequest,
  RestaurantServiceRequestStatus,
} from './entities/restaurant-service-request.entity';
import { RestaurantSessionsService } from './restaurant-sessions.service';
import { RestaurantSuiteAccessService } from './restaurant-suite-access.service';
import { RestaurantTablesService } from './restaurant-tables.service';

const DEFAULT_TYPES = [
  'call_waiter',
  'water',
  'bill',
  'cleaning',
  'cutlery',
  'tissue',
  'assistance',
  'custom',
];

@Injectable()
export class RestaurantAssistanceService {
  constructor(
    @InjectRepository(RestaurantServiceRequest)
    private readonly requests: Repository<RestaurantServiceRequest>,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    private readonly access: RestaurantSuiteAccessService,
    private readonly sessions: RestaurantSessionsService,
    private readonly tables: RestaurantTablesService,
    private readonly members: MembersService,
  ) {}

  allowedTypes() {
    return DEFAULT_TYPES;
  }

  async createPublic(
    slug: string,
    tableToken: string,
    body: { requestType: string; customText?: string },
  ) {
    const resolved = await this.tables.resolveByToken(slug, tableToken);
    if (!resolved) {
      throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Invalid table' });
    }
    await this.access.assertModule(resolved.location.id, 'customer_assist');
    if (!this.allowedTypes().includes(body.requestType)) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Invalid request type',
      });
    }
    const session = await this.sessions.ensureSessionForGuestOrder(
      resolved.location.id,
      resolved.table.id,
      resolved.table.assignedWaiterMemberId,
    );
    const row = this.requests.create({
      locationId: resolved.location.id,
      tableSessionId: session.id,
      tableId: resolved.table.id,
      requestType: body.requestType,
      customText: body.customText?.trim() || null,
      status: RestaurantServiceRequestStatus.PENDING,
    });
    return this.requests.save(row);
  }

  async listPending(user: User, locationId: string) {
    await this.assertFloor(user, locationId);
    await this.access.assertModule(locationId, 'customer_assist');
    return this.requests.find({
      where: { locationId, status: RestaurantServiceRequestStatus.PENDING },
      order: { createdAt: 'ASC' },
      take: 100,
    });
  }

  async updateStatus(
    user: User,
    locationId: string,
    requestId: string,
    status: RestaurantServiceRequestStatus,
  ) {
    await this.assertFloor(user, locationId);
    await this.access.assertModule(locationId, 'customer_assist');
    const row = await this.requests.findOne({ where: { id: requestId, locationId } });
    if (!row) {
      throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Request not found' });
    }
    row.status = status;
    if (status === RestaurantServiceRequestStatus.ACKNOWLEDGED) {
      row.acknowledgedAt = new Date();
    }
    if (status === RestaurantServiceRequestStatus.COMPLETED) {
      row.completedAt = new Date();
    }
    return this.requests.save(row);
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