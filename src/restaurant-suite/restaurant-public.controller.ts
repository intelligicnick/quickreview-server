import { GuestAssistance } from './restaurant.dto';
import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator';
import { RestaurantAssistanceService } from './restaurant-assistance.service';
import { RestaurantExtendedService } from './restaurant-extended.service';
import { RestaurantTablesService } from './restaurant-tables.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Location } from '../locations/location.entity';
import { MenuOrder } from '../menu/menu-order.entity';
import { createHash } from 'node:crypto';

@Controller('public/menu/:slug/restaurant')
@Public()
export class RestaurantPublicController {
  constructor(
    private readonly tables: RestaurantTablesService,
    private readonly assistance: RestaurantAssistanceService,
    private readonly extended: RestaurantExtendedService,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    @InjectRepository(MenuOrder) private readonly orders: Repository<MenuOrder>,
  ) {}

  @Get('table-context')
  async tableContext(@Param('slug') slug: string, @Query('t') token: string) {
    const resolved = await this.tables.resolveByToken(slug, token ?? '');
    if (!resolved) return { ok: false };
    const app = this.tables.publicMenuUrl(resolved.location, resolved.table.qrToken);
    return {
      ok: true,
      assistanceEnabled: resolved.assistanceEnabled,
      table: this.tables.serializeTable(resolved.table),
      menuUrl: app,
      locationName: resolved.location.name,
    };
  }

  @Post('assistance')
  createAssistance(
    @Param('slug') slug: string,
    @Body() body: GuestAssistance,
  ) {
    return this.assistance.createPublic(slug, body.tableToken, body);
  }

  @Get('upsell')
  async upsell(@Param('slug') slug: string, @Query('itemId') itemId?: string) {
    const location = await this.locations.findOne({ where: { slug } });
    if (!location) return [];
    return this.extended.publicUpsell(location.id, itemId);
  }

  @Get('my-orders')
  async myOrders(
    @Param('slug') slug: string,
    @Query('t') tableToken: string,
    @Query('sessionKey') sessionKey: string,
  ) {
    const resolved = await this.tables.resolveByToken(slug, tableToken ?? '');
    if (!resolved || !sessionKey?.trim()) return [];
    const hash = createHash('sha256').update(sessionKey.trim()).digest('hex');
    const rows = await this.orders.find({
      where: {
        locationId: resolved.location.id,
        restaurantTableId: resolved.table.id,
        guestSessionKeyHash: hash,
      },
      order: { createdAt: 'DESC' },
      take: 20,
    });
    return rows.map((o) => ({
      id: o.id,
      status: o.status,
      totalInr: o.totalInr,
      lines: o.lines,
      createdAt: o.createdAt.toISOString(),
    }));
  }
}