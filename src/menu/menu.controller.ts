import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from '../users/user.entity';
import {
  BulkMenuAvailabilityDto,
  CreateMenuCategoryDto,
  CreateMenuItemDto,
  MenuItemsQueryDto,
  QuickCommerceSetupDto,
  ReorderMenuDto,
  UpdateMenuCategoryDto,
  UpdateMenuItemDto,
  UpdateMenuSettingsDto,
} from './dto/menu.dto';
import type { UploadedImageFile } from '../scan/uploaded-file.type';
import { MENU_UPLOAD_MAX_BYTES } from './menu-photo.storage';
import { MenuService } from './menu.service';
import { MenuOrderService } from './menu-order.service';
import { CreatePublicMenuOrderDto, UpdateMenuOrderStatusDto } from './dto/menu-order.dto';
import { MenuComboService } from './menu-combo.service';
import { CreateMenuComboDto, UpdateMenuComboDto } from './dto/menu-combo.dto';

@Controller('locations')
export class MenuController {
  constructor(
    private readonly menu: MenuService,
    private readonly menuOrders: MenuOrderService,
    private readonly menuCombos: MenuComboService,
  ) {}

  @Get(':locationId/quickmenu')
  async hub(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
  ) {
    const hub = await this.menu.merchantHub(user, locationId);
    const combos = await this.menuCombos.listForLocation(locationId);
    return { ...hub, combos };
  }

  @Get(':locationId/quickmenu/workspace')
  async workspace(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
  ) {
    const workspace = await this.menu.workspace(user, locationId);
    const unresolvedCombos: { id: string; name: string; reason: string }[] = [];
    const combos = await this.menuCombos.listForLocation(locationId, { unresolved: unresolvedCombos });
    const counts = { ...workspace.counts, combos: combos.length + unresolvedCombos.length };
    return { ...workspace, counts, combos, unresolvedCombos };
  }

  @Get(':locationId/quickmenu/items')
  listItems(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Query() query: MenuItemsQueryDto,
  ) {
    return this.menu.listItems(user, locationId, query);
  }

  @Post(':locationId/quickmenu/reorder')
  reorder(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Body() dto: ReorderMenuDto,
  ) {
    return this.menu.reorder(user, locationId, dto);
  }

  @Patch(':locationId/quickmenu/bulk-availability')
  bulkAvailability(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Body() dto: BulkMenuAvailabilityDto,
  ) {
    return this.menu.bulkAvailability(user, locationId, dto);
  }

  @Post(':locationId/quickmenu/setup')
  completeSetup(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Body() dto: QuickCommerceSetupDto,
    @Query('compact') compact?: string,
  ) {
    return this.menu.completeSetup(user, locationId, dto, compact === '1');
  }

  @Post(':locationId/quickmenu/banner')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: MENU_UPLOAD_MAX_BYTES } }))
  uploadCatalogBanner(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @UploadedFile() file?: UploadedImageFile,
  ) {
    if (!file?.buffer) {
      throw new BadRequestException('image file is required');
    }
    return this.menu.uploadCatalogBanner(user, locationId, file);
  }

  @Delete(':locationId/quickmenu/banner')
  deleteCatalogBanner(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
  ) {
    return this.menu.deleteCatalogBanner(user, locationId);
  }

  @Patch(':locationId/quickmenu')
  updateSettings(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Body() dto: UpdateMenuSettingsDto,
    @Query('compact') compact?: string,
  ) {
    return this.menu.updateSettings(user, locationId, dto, compact === '1');
  }

  @Post(':locationId/quickmenu/categories')
  createCategory(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Body() dto: CreateMenuCategoryDto,
  ) {
    return this.menu.createCategory(user, locationId, dto);
  }

  @Patch(':locationId/quickmenu/categories/:categoryId')
  updateCategory(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('categoryId', new ParseUUIDPipe({ version: '4' })) categoryId: string,
    @Body() dto: UpdateMenuCategoryDto,
    @Query('compact') compact?: string,
  ) {
    return this.menu.updateCategory(user, locationId, categoryId, dto, compact === '1');
  }

  @Delete(':locationId/quickmenu/categories/:categoryId')
  deleteCategory(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('categoryId', new ParseUUIDPipe({ version: '4' })) categoryId: string,
  ) {
    return this.menu.deleteCategory(user, locationId, categoryId);
  }

  @Post(':locationId/quickmenu/categories/:categoryId/items')
  createItem(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('categoryId', new ParseUUIDPipe({ version: '4' })) categoryId: string,
    @Body() dto: CreateMenuItemDto,
  ) {
    return this.menu.createItem(user, locationId, categoryId, dto);
  }

  @Patch(':locationId/quickmenu/items/:itemId')
  updateItem(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('itemId', new ParseUUIDPipe({ version: '4' })) itemId: string,
    @Body() dto: UpdateMenuItemDto,
  ) {
    return this.menu.updateItem(user, locationId, itemId, dto);
  }

  @Delete(':locationId/quickmenu/items/:itemId')
  deleteItem(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('itemId', new ParseUUIDPipe({ version: '4' })) itemId: string,
  ) {
    return this.menu.deleteItem(user, locationId, itemId);
  }

  @Post(':locationId/quickmenu/items/:itemId/photos/:slot')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: MENU_UPLOAD_MAX_BYTES } }))
  uploadItemPhoto(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('itemId', new ParseUUIDPipe({ version: '4' })) itemId: string,
    @Param('slot', ParseIntPipe) slot: number,
    @UploadedFile() file?: UploadedImageFile,
  ) {
    if (!file?.buffer) {
      throw new BadRequestException('image file is required');
    }
    return this.menu.uploadItemPhoto(user, locationId, itemId, slot, file);
  }

  @Delete(':locationId/quickmenu/items/:itemId/photos/:slot')
  deleteItemPhoto(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('itemId', new ParseUUIDPipe({ version: '4' })) itemId: string,
    @Param('slot', ParseIntPipe) slot: number,
  ) {
    return this.menu.deleteItemPhoto(user, locationId, itemId, slot);
  }

  @Post(':locationId/quickmenu/orders')
  createOrder(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Body() dto: CreatePublicMenuOrderDto,
  ) {
    return this.menuOrders.createMerchantOrder(user, locationId, dto);
  }

  @Get(':locationId/quickmenu/orders')
  listOrders(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
  ) {
    return this.menuOrders.listForLocation(user, locationId);
  }

  @Patch(':locationId/quickmenu/orders/:orderId')
  updateOrderStatus(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Body() dto: UpdateMenuOrderStatusDto,
  ) {
    return this.menuOrders.updateStatus(user, locationId, orderId, dto);
  }

  @Post(':locationId/quickmenu/combos')
  createCombo(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Body() dto: CreateMenuComboDto,
  ) {
    return this.menuCombos.create(user, locationId, dto);
  }

  @Patch(':locationId/quickmenu/combos/:comboId')
  updateCombo(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('comboId', new ParseUUIDPipe({ version: '4' })) comboId: string,
    @Body() dto: UpdateMenuComboDto,
  ) {
    return this.menuCombos.update(user, locationId, comboId, dto);
  }

  @Delete(':locationId/quickmenu/combos/:comboId')
  deleteCombo(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('comboId', new ParseUUIDPipe({ version: '4' })) comboId: string,
  ) {
    return this.menuCombos.remove(user, locationId, comboId);
  }

  @Post(':locationId/quickmenu/orders/:orderId/crm-sale')
  crmSaleFromOrder(
    @CurrentUser() user: User,
    @Param('locationId', new ParseUUIDPipe({ version: '4' })) locationId: string,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
  ) {
    return this.menuOrders.createCrmSaleFromOrder(user, locationId, orderId);
  }
}
