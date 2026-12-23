import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from '../users/user.entity';
import { CrmService } from './crm.service';
import { ImportCrmStateDto, ReplaceCrmStateDto } from './dto/crm-state.dto';

@Controller('businesses/:businessId/crm')
export class CrmController {
  constructor(private readonly crm: CrmService) {}

  @Get()
  getState(
    @CurrentUser() user: User,
    @Param('businessId', new ParseUUIDPipe({ version: '4' })) businessId: string,
  ) {
    return this.crm.getState(user, businessId);
  }

  @Put()
  replaceState(
    @CurrentUser() user: User,
    @Param('businessId', new ParseUUIDPipe({ version: '4' })) businessId: string,
    @Body() body: ReplaceCrmStateDto | Record<string, unknown>,
  ) {
    const raw =
      body && typeof body === 'object' && 'state' in body && body.state
        ? (body as ReplaceCrmStateDto).state
        : body;
    return this.crm.replaceState(user, businessId, raw);
  }

  @Post('import')
  @HttpCode(HttpStatus.CREATED)
  importState(
    @CurrentUser() user: User,
    @Param('businessId', new ParseUUIDPipe({ version: '4' })) businessId: string,
    @Body() dto: ImportCrmStateDto,
  ) {
    return this.crm.importState(user, businessId, dto.state, dto.force === true);
  }
}