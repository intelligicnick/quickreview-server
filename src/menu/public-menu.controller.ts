import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { MenuService } from './menu.service';
import { MenuOrderService } from './menu-order.service';
import { MenuComboService } from './menu-combo.service';
import { CreatePublicMenuOrderDto } from './dto/menu-order.dto';

@Controller('public/menu')
@Public()
export class PublicMenuController {
  constructor(
    private readonly menu: MenuService,
    private readonly menuOrders: MenuOrderService,
    private readonly menuCombos: MenuComboService,
  ) {}

  @Get('locations/:locationId/banner')
  @Header('Cache-Control', 'public, max-age=86400')
  async catalogBanner(
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Res() res: Response,
  ) {
    const photo = await this.menu.getCatalogBanner(locationId);
    if (!photo) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', photo.mimeType);
    res.send(photo.data);
  }

  @Get('items/:itemId/photos/:slot')
  @Header('Cache-Control', 'public, max-age=86400')
  async itemPhoto(
    @Param('itemId', new ParseUUIDPipe({ version: '4' })) itemId: string,
    @Param('slot', ParseIntPipe) slot: number,
    @Res() res: Response,
  ) {
    const photo = await this.menu.getItemPhoto(itemId, slot);
    if (!photo) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', photo.mimeType);
    res.send(photo.data);
  }

  @Get(':slug')
  async getMenu(@Param('slug') slug: string) {
    const menu = await this.menu.getPublicMenu(slug);
    const combos = await this.menuCombos.listForLocation(menu.locationId, {
      availableOnly: true,
    });
    return { ...menu, combos };
  }

  @Post(':slug/orders')
  placeOrder(@Param('slug') slug: string, @Body() dto: CreatePublicMenuOrderDto) {
    return this.menuOrders.createPublicOrder(slug, dto);
  }
}
