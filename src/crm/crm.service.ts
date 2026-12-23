import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { Location } from '../locations/location.entity';
import { MembersService } from '../members/members.service';
import { BillingProduct } from '../platform/enums/billing-product.enum';
import { SubscriptionsService } from '../platform/subscriptions.service';
import { User } from '../users/user.entity';
import { CrmWorkspace } from './crm-workspace.entity';
import {
  emptyCrmState,
  isCrmStateEmpty,
  normalizeImportedState,
  type CrmWorkspaceState,
} from './crm.types';

@Injectable()
export class CrmService {
  constructor(
    @InjectRepository(CrmWorkspace) private readonly workspaces: Repository<CrmWorkspace>,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    private readonly members: MembersService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  async getState(user: User, businessId: string): Promise<CrmWorkspaceState> {
    await this.members.assertMember(user, businessId);
    await this.assertCrmEntitlement(businessId);
    const row = await this.workspaces.findOne({ where: { businessId } });
    if (!row) return emptyCrmState();
    return normalizeImportedState(row.state);
  }

  async replaceState(user: User, businessId: string, raw: unknown): Promise<CrmWorkspaceState> {
    await this.members.assertMember(user, businessId);
    await this.assertCrmEntitlement(businessId);
    const state = normalizeImportedState(raw);
    if (JSON.stringify(state).length > 2_000_000) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'CRM payload too large',
      });
    }
    let row = await this.workspaces.findOne({ where: { businessId } });
    if (!row) {
      row = this.workspaces.create({ businessId, state: state as unknown as Record<string, unknown> });
    } else {
      row.state = state as unknown as Record<string, unknown>;
    }
    await this.workspaces.save(row);
    return state;
  }

  async importState(
    user: User,
    businessId: string,
    raw: unknown,
    force = false,
  ): Promise<{ imported: boolean; state: CrmWorkspaceState }> {
    await this.members.assertMember(user, businessId);
    await this.assertCrmEntitlement(businessId);
    const incoming = normalizeImportedState(raw);
    const existing = await this.workspaces.findOne({ where: { businessId } });
    const existingState = existing ? normalizeImportedState(existing.state) : emptyCrmState();
    if (!force && !isCrmStateEmpty(existingState)) {
      return { imported: false, state: existingState };
    }
    if (isCrmStateEmpty(incoming)) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Import payload is empty',
      });
    }
    const state = await this.replaceState(user, businessId, incoming);
    return { imported: true, state };
  }

  private async assertCrmEntitlement(businessId: string): Promise<void> {
    const locs = await this.locations.find({
      where: { businessId },
      select: ['id'],
      take: 50,
    });
    if (locs.length === 0) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'No location found for this business',
      });
    }
    for (const loc of locs) {
      if (await this.subscriptions.hasActiveProduct(loc.id, BillingProduct.QUICK_CRM)) {
        return;
      }
    }
    throw new ForbiddenException({
      code: ERROR_CODES.PAYMENT_REQUIRED,
      message: 'Quick CRM is not active for this business. Choose a plan in Subscription.',
    });
  }
}