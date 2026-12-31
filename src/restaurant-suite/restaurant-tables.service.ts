import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { IsNull, Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { Location } from '../locations/location.entity';
import { MANAGER_ROLES } from '../members/member-role.enum';
import { MembersService } from '../members/members.service';
import { QrCodesService } from '../platform/qr-codes.service';
import { commerceHubTablePublicUrl } from '../platform/qr-target.util';
import { User } from '../users/user.entity';
import { RestaurantSection } from './entities/restaurant-section.entity';
import { RestaurantTable } from './entities/restaurant-table.entity';
import { RestaurantSuiteAccessService } from './restaurant-suite-access.service';

function newTableToken(): string {
  return randomBytes(24).toString('base64url');
}

@Injectable()
export class RestaurantTablesService {
  constructor(
    @InjectRepository(RestaurantTable) private readonly tables: Repository<RestaurantTable>,
    @InjectRepository(RestaurantSection) private readonly sections: Repository<RestaurantSection>,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    private readonly members: MembersService,
    private readonly access: RestaurantSuiteAccessService,
    private readonly qrCodes: QrCodesService,
    private readonly config: ConfigService,
  ) {}

  async listSections(user: User, locationId: string) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'table_qr');
    return this.sections.find({
      where: { locationId },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
  }

  async createSection(user: User, locationId: string, name: string) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'table_qr');
    const row = this.sections.create({ locationId, name: name.trim(), sortOrder: 0 });
    return this.sections.save(row);
  }

  async listTables(user: User, locationId: string) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'table_qr');
    const location = await this.locations.findOne({ where: { id: locationId } });
    const rows = await this.tables.find({
      where: { locationId, archivedAt: IsNull() },
      order: { label: 'ASC' },
    });
    if (!location) return rows.map((t) => this.serializeTable(t));
    return rows.map((t) => ({
      ...this.serializeTable(t),
      guestMenuUrl: this.publicMenuUrl(location, t.qrToken),
    }));
  }

  async createTable(
    user: User,
    locationId: string,
    dto: { label: string; capacity?: number; sectionId?: string | null },
  ) {
    await this.assertManager(user, locationId);
    const suite = await this.access.assertModule(locationId, 'table_qr');
    const limit = suite.settings.tableLimit;
    if (limit != null) {
      const count = await this.tables.count({
        where: { locationId, archivedAt: IsNull() },
      });
      if (count >= limit) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Table limit reached for your plan',
        });
      }
    }
    if (dto.sectionId && !(await this.sections.exist({ where: { locationId, id: dto.sectionId } }))) {
      throw new NotFoundException('Section not found');
    }
    const label = dto.label.trim();
    const dup = await this.tables.findOne({
      where: { locationId, label, archivedAt: IsNull() },
    });
    if (dup) {
      throw new BadRequestException({
        code: ERROR_CODES.CONFLICT,
        message: 'Table label already exists',
      });
    }
    const table = this.tables.create({
      locationId,
      label,
      capacity: dto.capacity ?? 4,
      sectionId: dto.sectionId ?? null,
      qrToken: newTableToken(),
      isActive: true,
    });
    await this.tables.save(table);
    return this.serializeTable(table);
  }

  async regenerateToken(user: User, locationId: string, tableId: string) {
    await this.assertManager(user, locationId);
    await this.access.assertModule(locationId, 'table_qr');
    const table = await this.requireTable(locationId, tableId);
    table.qrToken = newTableToken();
    await this.tables.save(table);
    return this.serializeTable(table);
  }

  async resolveByToken(slug: string, token: string) {
    if (typeof token !== 'string' || !token.trim()) return null;
    const location = await this.locations.findOne({ where: { slug } });
    if (!location) return null;
    const config = await this.access.getSuiteConfigForLocation(location.id);
    if (!config?.modules.table_qr) return null;
    const table = await this.tables.findOne({
      where: { locationId: location.id, qrToken: token.trim(), archivedAt: IsNull() },
    });
    if (!table || !table.isActive) return null;
    return { location, table, assistanceEnabled: Boolean(config.modules.customer_assist) };
  }

  serializeTable(table: RestaurantTable) {
    return {
      id: table.id,
      locationId: table.locationId,
      sectionId: table.sectionId,
      label: table.label,
      capacity: table.capacity,
      isActive: table.isActive,
      assignedWaiterMemberId: table.assignedWaiterMemberId,
      qrToken: table.qrToken,
    };
  }

  publicMenuUrl(location: Location, token: string): string {
    const app = this.config.get<string>('APP_URL') ?? 'http://localhost:5173';
    const slug = location.slug ?? location.reviewCode ?? '';
    return commerceHubTablePublicUrl(app, slug, token);
  }

  async requireTable(locationId: string, tableId: string): Promise<RestaurantTable> {
    const table = await this.tables.findOne({
      where: { id: tableId, locationId, archivedAt: IsNull() },
    });
    if (!table) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Table not found',
      });
    }
    return table;
  }

  private async assertManager(user: User, locationId: string) {
    const location = await this.locations.findOne({ where: { id: locationId } });
    if (!location) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Location not found',
      });
    }
    await this.members.assertMember(user, location.businessId, MANAGER_ROLES);
  }
}