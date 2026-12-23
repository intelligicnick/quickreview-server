import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { SuperAdminGuard } from '../admin/guards/super-admin.guard';
import {
  CreatePluginRegistryDto,
  SetGlobalDisableDto,
  UpdatePluginRegistryDto,
} from './dto/plugins.dto';
import { getFunctionCatalog } from './function-catalog';
import { listPluginHandlers } from './plugin-handler.registry';
import { PluginsAdminService } from './plugins-admin.service';

@Controller('admin/plugins')
@UseGuards(SuperAdminGuard)
export class PluginsAdminController {
  constructor(private readonly admin: PluginsAdminService) {}

  @Get('handlers')
  listHandlers() {
    return listPluginHandlers();
  }

  @Get('function-catalog')
  functionCatalog() {
    return getFunctionCatalog();
  }

  @Get()
  list() {
    return this.admin.listPlugins();
  }

  @Get(':id')
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.admin.getPlugin(id);
  }

  @Post()
  create(@Body() dto: CreatePluginRegistryDto) {
    return this.admin.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdatePluginRegistryDto,
  ) {
    return this.admin.update(id, dto);
  }

  @Post(':id/publish')
  publish(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.admin.publish(id);
  }

  @Post(':id/unpublish')
  unpublish(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.admin.unpublish(id);
  }

  @Post(':id/archive')
  archive(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.admin.archive(id);
  }

  @Patch(':id/global-disable')
  globalDisable(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: SetGlobalDisableDto,
  ) {
    return this.admin.setGlobalDisable(id, dto.disabled);
  }

  @Get(':id/installations')
  installations(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.admin.listInstallations(id);
  }
}