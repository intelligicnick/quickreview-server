import {
  Body,
  NotFoundException,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from '../users/user.entity';
import { RestaurantAssistanceService } from './restaurant-assistance.service';
import { RestaurantBillingService } from './restaurant-billing.service';
import { RestaurantExtendedService } from './restaurant-extended.service';
import { RestaurantFloorService } from './restaurant-floor.service';
import { RestaurantKotService } from './restaurant-kot.service';
import { RestaurantSessionsService } from './restaurant-sessions.service';
import { RestaurantSettingsService } from './restaurant-settings.service';
import { RestaurantTablesService } from './restaurant-tables.service';
import {
  CreateSection, CreateTable, ModuleParams, ModuleToggle, OpenSession,
  ReviewedOrders, SessionBill, UpdateAssistance, WaiterOrder,
} from './restaurant.dto';
import { MenuOrderPlacementService } from '../menu/menu-order-placement.service';
import { MenuOrderSource } from '../menu/menu-order.entity';
import { Location } from '../locations/location.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MembersService } from '../members/members.service';
import { RESTAURANT_FLOOR_ROLES, MANAGER_ROLES } from '../members/member-role.enum';
import { RestaurantSuiteAccessService } from './restaurant-suite-access.service';

@Controller('locations/:locationId/restaurant')
export class RestaurantController {
  constructor(
    private readonly tables: RestaurantTablesService,
    private readonly sessions: RestaurantSessionsService,
    private readonly floor: RestaurantFloorService,
    private readonly assistance: RestaurantAssistanceService,
    private readonly kot: RestaurantKotService,
    private readonly billing: RestaurantBillingService,
    private readonly extended: RestaurantExtendedService,
    private readonly settings: RestaurantSettingsService,
    private readonly placement: MenuOrderPlacementService,
    private readonly access: RestaurantSuiteAccessService,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    private readonly members: MembersService,
  ) {}

  @Get('status')
  status(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
  ) {
    return this.settings.getStatus(user, locationId);
  }

  @Patch('modules/:moduleId')
  setModule(
    @CurrentUser() user: User,
    @Param() { locationId, moduleId }: ModuleParams,
    @Body() body: ModuleToggle,
  ) {
    return this.settings.setModule(user, locationId, moduleId, body.enabled);
  }

  @Get('sections')
  listSections(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
  ) {
    return this.tables.listSections(user, locationId);
  }

  @Post('sections')
  createSection(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Body() body: CreateSection,
  ) {
    return this.tables.createSection(user, locationId, body.name);
  }

  @Get('tables')
  listTables(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
  ) {
    return this.tables.listTables(user, locationId);
  }

  @Post('tables')
  createTable(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Body() body: CreateTable,
  ) {
    return this.tables.createTable(user, locationId, body);
  }

  @Post('tables/:tableId/rotate-token')
  rotateToken(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('tableId') tableId: string,
  ) {
    return this.tables.regenerateToken(user, locationId, tableId);
  }

  @Get('live-tables')
  liveTables(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
  ) {
    return this.floor.liveDashboard(user, locationId);
  }

  @Post('sessions/open')
  openSession(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Body() body: OpenSession,
  ) {
    return this.sessions.openSession(user, locationId, body.tableId, {
      guestCount: body.guestCount,
    });
  }

  @Post('sessions/:sessionId/close')
  closeSession(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('sessionId') sessionId: string,
  ) {
    return this.sessions.closeSession(user, locationId, sessionId);
  }

  @Get('assistance/pending')
  pendingAssistance(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
  ) {
    return this.assistance.listPending(user, locationId);
  }

  @Patch('assistance/:requestId')
  updateAssistance(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('requestId') requestId: string,
    @Body() body: UpdateAssistance,
  ) {
    return this.assistance.updateStatus(user, locationId, requestId, body.status);
  }

  @Post('orders/:orderId/kot')
  createKot(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('orderId') orderId: string,
  ) {
    return this.kot.generateKot(user, locationId, orderId);
  }

  @Get('kitchen/orders')
  kitchenOrders(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
  ) {
    return this.kot.listForKitchen(user, locationId);
  }

  @Get('sessions/:sessionId/bill')
  reviewBill(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('sessionId') sessionId: string,
  ) {
    return this.billing.review(user, locationId, sessionId);
  }

  @Post('sessions/:sessionId/bill')
  sessionBill(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('sessionId') sessionId: string,
    @Body() body: SessionBill,
  ) {
    return this.billing.generateSessionBill(user, locationId, sessionId, body.tipInr, body.reviewedOrderIds);
  }

  @Post('bills/:billId/settle')
  settleBill(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('billId') billId: string,
    @Body() body: ReviewedOrders,
  ) {
    return this.billing.settleBill(user, locationId, billId, body.reviewedOrderIds);
  }

  @Post('waiter/orders')
  async waiterOrder(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Body() body: WaiterOrder,
  ) {
    const location = await this.locations.findOne({ where: { id: locationId } });
    if (!location?.slug) throw new NotFoundException('Location or menu not found');
    await this.members.assertMember(user, location.businessId, [
      ...MANAGER_ROLES,
      ...RESTAURANT_FLOOR_ROLES,
    ]);
    await this.access.assertModule(locationId, 'waiter_staff');
    const table = await this.tables.requireTable(locationId, body.tableId);
    const session = await this.sessions.openSession(user, locationId, table.id);
    const member = await this.members.assertMember(user, location.businessId);
    return this.placement.place(locationId, body, {
      restaurantTableId: table.id,
      tableSessionId: session.id,
      orderSource: MenuOrderSource.WAITER,
      createdByMemberId: member?.id ?? null,
      assignedWaiterMemberId: table.assignedWaiterMemberId,
    });
  }

  @Get('reservations')
  reservations(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
  ) {
    return this.extended.listReservations(user, locationId);
  }

  @Get('waitlist')
  waitlist(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
  ) {
    return this.extended.listWaitlist(user, locationId);
  }

  @Get('analytics/sales')
  sales(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.extended.salesSummary(
      user,
      locationId,
      new Date(from),
      new Date(to),
    );
  }
}