import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from '../users/user.entity';
import {
  PluginContribQueryDto,
  PluginStoreQueryDto,
  UninstallPluginDto,
  UpdatePluginConfigDto,
} from './dto/plugins.dto';
import { PluginsService } from './plugins.service';

@Controller('businesses/:businessId/plugins')
export class PluginsController {
  constructor(private readonly plugins: PluginsService) {}

  @Get('contrib')
  contrib(
    @CurrentUser() user: User,
    @Param('businessId', new ParseUUIDPipe({ version: '4' })) businessId: string,
    @Query() query: PluginContribQueryDto,
  ) {
    return this.plugins.getContrib(user, businessId, query.surface, query.locationId);
  }

  @Get('store')
  listStore(
    @CurrentUser() user: User,
    @Param('businessId', new ParseUUIDPipe({ version: '4' })) businessId: string,
    @Query() query: PluginStoreQueryDto,
  ) {
    return this.plugins.listStore(user, businessId, query.q, query.category);
  }

  @Get('store/:slug')
  storeDetail(
    @CurrentUser() user: User,
    @Param('businessId', new ParseUUIDPipe({ version: '4' })) businessId: string,
    @Param('slug') slug: string,
  ) {
    return this.plugins.getPluginDetailForStore(user, businessId, slug);
  }

  @Get()
  listMine(
    @CurrentUser() user: User,
    @Param('businessId', new ParseUUIDPipe({ version: '4' })) businessId: string,
  ) {
    return this.plugins.listMine(user, businessId);
  }

  @Post(':slug/install')
  install(
    @CurrentUser() user: User,
    @Param('businessId', new ParseUUIDPipe({ version: '4' })) businessId: string,
    @Param('slug') slug: string,
  ) {
    return this.plugins.install(user, businessId, slug);
  }

  @Patch(':slug/activate')
  activate(
    @CurrentUser() user: User,
    @Param('businessId', new ParseUUIDPipe({ version: '4' })) businessId: string,
    @Param('slug') slug: string,
  ) {
    return this.plugins.setActive(user, businessId, slug, true);
  }

  @Patch(':slug/deactivate')
  deactivate(
    @CurrentUser() user: User,
    @Param('businessId', new ParseUUIDPipe({ version: '4' })) businessId: string,
    @Param('slug') slug: string,
  ) {
    return this.plugins.setActive(user, businessId, slug, false);
  }

  @Patch(':slug/config')
  updateConfig(
    @CurrentUser() user: User,
    @Param('businessId', new ParseUUIDPipe({ version: '4' })) businessId: string,
    @Param('slug') slug: string,
    @Body() dto: UpdatePluginConfigDto,
  ) {
    return this.plugins.updateConfig(user, businessId, slug, dto.config);
  }

  @Delete(':slug')
  uninstall(
    @CurrentUser() user: User,
    @Param('businessId', new ParseUUIDPipe({ version: '4' })) businessId: string,
    @Param('slug') slug: string,
    @Body() dto: UninstallPluginDto,
  ) {
    return this.plugins.uninstall(user, businessId, slug, dto.purgeData === true);
  }
}