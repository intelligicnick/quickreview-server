import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { Location } from '../locations/location.entity';
import { MenuOrder } from '../menu/menu-order.entity';
import { MANAGER_ROLES } from '../members/member-role.enum';
import { MembersService } from '../members/members.service';
import { User } from '../users/user.entity';
import { RestaurantItemKitchenSection } from './entities/restaurant-item-kitchen-section.entity';
import { RestaurantManagerApproval } from './entities/restaurant-manager-approval.entity';
import { RestaurantMenuSchedule } from './entities/restaurant-menu-schedule.entity';
import { RestaurantReservation } from './entities/restaurant-reservation.entity';
import { RestaurantUpsellRule } from './entities/restaurant-upsell-rule.entity';
import { RestaurantWaitlistEntry } from './entities/restaurant-waitlist-entry.entity';
import { RestaurantSuiteAccessService } from './restaurant-suite-access.service';

@Injectable()
export class RestaurantExtendedService {
  constructor(
    @InjectRepository(RestaurantReservation) private readonly reservations: Repository<RestaurantReservation>,
    @InjectRepository(RestaurantWaitlistEntry) private readonly waitlist: Repository<RestaurantWaitlistEntry>,
    @InjectRepository(RestaurantMenuSchedule) private readonly schedules: Repository<RestaurantMenuSchedule>,
    @InjectRepository(RestaurantUpsellRule) private readonly upsell: Repository<RestaurantUpsellRule>,
    @InjectRepository(RestaurantItemKitchenSection)
    private readonly kitchenMap: Repository<RestaurantItemKitchenSection>,
    @InjectRepository(RestaurantManagerApproval)
    private readonly approvals: Repository<RestaurantManagerApproval>,
    @InjectRepository(MenuOrder) private readonly orders: Repository<MenuOrder>,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    private readonly members: MembersService,
    private readonly access: RestaurantSuiteAccessService,
  ) {}

  async listReservations(user: User, locationId: string) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'reservations');
    return this.reservations.find({
      where: { locationId },
      order: { startsAt: 'ASC' },
      take: 100,
    });
  }

  async createReservation(
    user: User,
    locationId: string,
    body: Partial<RestaurantReservation>,
  ) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'reservations');
    const row = this.reservations.create({ locationId, ...body } as RestaurantReservation);
    return this.reservations.save(row);
  }

  async listWaitlist(user: User, locationId: string) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'reservations');
    return this.waitlist.find({
      where: { locationId, status: 'waiting' },
      order: { createdAt: 'ASC' },
    });
  }

  async addWaitlist(user: User, locationId: string, body: Partial<RestaurantWaitlistEntry>) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'reservations');
    const row = this.waitlist.create({ locationId, ...body } as RestaurantWaitlistEntry);
    return this.waitlist.save(row);
  }

  async listSchedules(user: User, locationId: string) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'menu_schedule');
    return this.schedules.find({ where: { locationId } });
  }

  async listUpsell(user: User, locationId: string) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'smart_upsell');
    return this.upsell.find({ where: { locationId, isEnabled: true } });
  }

  async publicUpsell(locationId: string, itemId?: string) {
    const config = await this.access.getSuiteConfigForLocation(locationId);
    if (!config?.modules.smart_upsell) return [];
    const rows = await this.upsell.find({ where: { locationId, isEnabled: true } });
    return rows.filter(
      (r) => !itemId || r.triggerItemId === itemId || r.triggerItemId == null,
    );
  }

  async salesSummary(user: User, locationId: string, from: Date, to: Date) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'analytics');
    const rows = await this.orders.find({
      where: { locationId, createdAt: Between(from, to) },
    });
    const total = rows.reduce((s, o) => s + o.totalInr, 0);
    return {
      orderCount: rows.length,
      totalInr: total,
      avgOrderInr: rows.length ? Math.round(total / rows.length) : 0,
    };
  }

  async kitchenSections(user: User, locationId: string) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'kitchen_kds');
    return this.kitchenMap.find({ where: { locationId } });
  }

  async requestApproval(
    user: User,
    locationId: string,
    body: { actionType: string; reason?: string; referenceId?: string },
  ) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'advanced_controls');
    const location = await this.loc(locationId);
    const member = await this.members.assertMember(user, location.businessId, MANAGER_ROLES);
    const row = this.approvals.create({
      locationId,
      actionType: body.actionType,
      requestedByMemberId: member?.id ?? user.id,
      reason: body.reason ?? null,
      referenceId: body.referenceId ?? null,
      status: 'pending',
    });
    return this.approvals.save(row);
  }

  private async loc(locationId: string) {
    const location = await this.locations.findOne({ where: { id: locationId } });
    if (!location) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Location not found',
      });
    }
    return location;
  }

  private async assertManager(user: User, locationId: string) {
    const location = await this.loc(locationId);
    await this.members.assertMember(user, location.businessId, MANAGER_ROLES);
  }
}