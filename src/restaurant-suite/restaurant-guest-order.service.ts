import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { ERROR_CODES } from '../common/constants';
import { CreatePublicMenuOrderDto } from '../menu/dto/menu-order.dto';
import { MenuOrderPlacementService } from '../menu/menu-order-placement.service';
import {
  MenuOrderApprovalStatus,
  MenuOrderSource,
} from '../menu/menu-order.entity';
import { RestaurantSessionsService } from './restaurant-sessions.service';
import { RestaurantSuiteAccessService } from './restaurant-suite-access.service';
import { RestaurantTablesService } from './restaurant-tables.service';

@Injectable()
export class RestaurantGuestOrderService {
  constructor(
    private readonly access: RestaurantSuiteAccessService,
    private readonly tables: RestaurantTablesService,
    private readonly sessions: RestaurantSessionsService,
    private readonly placement: MenuOrderPlacementService,
  ) {}

  async placeGuestOrder(slug: string, dto: CreatePublicMenuOrderDto) {
    const token = dto.tableToken?.trim();
    if (!token) {
      return this.placement.placeBySlug(slug, dto);
    }
    const resolved = await this.tables.resolveByToken(slug, token);
    if (!resolved) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Invalid table',
      });
    }
    const { location, table } = resolved;
    const config = await this.access.getSuiteConfigForLocation(location.id);
    if (!config?.modules.table_qr || !config.settings.customerQrOrdering) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Table ordering is not enabled',
      });
    }
    const session = await this.sessions.ensureSessionForGuestOrder(
      location.id,
      table.id,
      table.assignedWaiterMemberId,
    );
    const guestSessionKey =
      dto.guestSessionKey?.trim() || randomBytes(16).toString('base64url');

    let approvalStatus = MenuOrderApprovalStatus.NONE;
    const mode = config.settings.orderApprovalMode ?? 'direct';
    if (mode === 'waiter' || mode === 'manager') {
      approvalStatus = MenuOrderApprovalStatus.PENDING;
    }

    const order = await this.placement.placeBySlug(slug, {
      ...dto,
      fulfillmentType: 'dine_in',
      tableLabel: dto.tableLabel?.trim() || table.label,
    }, {
      restaurantTableId: table.id,
      tableSessionId: session.id,
      orderSource: MenuOrderSource.GUEST_QR,
      assignedWaiterMemberId: table.assignedWaiterMemberId,
      guestSessionKey,
      approvalStatus,
    });

    return {
      ...order,
      guestSessionKey,
      tableLabel: table.label,
    };
  }

  guestSessionHash(key: string): string {
    return createHash('sha256').update(key).digest('hex');
  }
}