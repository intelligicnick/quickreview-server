import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { Business } from '../businesses/business.entity';
import { getFunctionCatalog, validateFunctionDefinition } from './function-catalog';
import { PluginInstallationStatus } from './enums/plugin-installation-status.enum';
import { PluginPublicationStatus } from './enums/plugin-publication-status.enum';
import { BusinessPluginInstallation } from './entities/business-plugin-installation.entity';
import { PluginRegistry } from './entities/plugin-registry.entity';
import type { PluginFunctionDefinition } from './plugin-listing.types';
import {
  assertHandlerId,
  getPluginHandler,
  listPluginHandlers,
} from './plugin-handler.registry';
import type { CreatePluginRegistryDto, UpdatePluginRegistryDto } from './dto/plugins.dto';
import { PluginsService } from './plugins.service';

@Injectable()
export class PluginsAdminService {
  constructor(
    @InjectRepository(PluginRegistry) private readonly registry: Repository<PluginRegistry>,
    @InjectRepository(BusinessPluginInstallation)
    private readonly installations: Repository<BusinessPluginInstallation>,
    @InjectRepository(Business) private readonly businesses: Repository<Business>,
    private readonly plugins: PluginsService,
  ) {}

  handlerCatalog() {
    return listPluginHandlers();
  }

  functionCatalog() {
    return getFunctionCatalog();
  }

  async listPlugins() {
    const rows = await this.registry.find({ order: { sortOrder: 'ASC', name: 'ASC' } });
    const withCounts = await Promise.all(
      rows.map(async (row) => ({
        ...this.toAdminDto(row),
        installationCount: await this.plugins.installationCount(row.id),
      })),
    );
    return withCounts;
  }

  async getPlugin(id: string) {
    const row = await this.registry.findOne({ where: { id } });
    if (!row) {
      throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Plugin not found' });
    }
    return {
      ...this.toAdminDto(row),
      installationCount: await this.plugins.installationCount(row.id),
    };
  }

  async create(dto: CreatePluginRegistryDto) {
    assertHandlerId(dto.handlerId);
    const exists = await this.registry.exist({ where: { slug: dto.slug } });
    if (exists) {
      throw new BadRequestException({
        code: ERROR_CODES.CONFLICT,
        message: 'Slug already in use',
      });
    }
    const listing = { ...dto.listing };
    if (dto.functionDefinition) {
      this.assertFunctionDef(dto.functionDefinition);
      listing.functionDefinition = dto.functionDefinition;
    }
    const handler = getPluginHandler(dto.handlerId);
    if (!listing.configSchema) {
      listing.configSchema = handler.defaultConfigSchema;
    }
    const row = this.registry.create({
      slug: dto.slug,
      handlerId: dto.handlerId,
      name: dto.name,
      shortDescription: dto.shortDescription,
      longDescription: dto.longDescription ?? null,
      listing,
      sortOrder: dto.sortOrder ?? 0,
      publicationStatus: PluginPublicationStatus.DRAFT,
    });
    await this.registry.save(row);
    this.plugins.invalidateAll();
    return this.getPlugin(row.id);
  }

  async update(id: string, dto: UpdatePluginRegistryDto) {
    const row = await this.registry.findOne({ where: { id } });
    if (!row) {
      throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Plugin not found' });
    }
    if (dto.slug && dto.slug !== row.slug) {
      const taken = await this.registry.exist({ where: { slug: dto.slug } });
      if (taken) {
        throw new BadRequestException({
          code: ERROR_CODES.CONFLICT,
          message: 'Slug already in use',
        });
      }
      row.slug = dto.slug;
    }
    if (dto.handlerId) {
      assertHandlerId(dto.handlerId);
      row.handlerId = dto.handlerId;
    }
    if (dto.name != null) row.name = dto.name;
    if (dto.shortDescription != null) row.shortDescription = dto.shortDescription;
    if (dto.longDescription !== undefined) row.longDescription = dto.longDescription;
    if (dto.sortOrder != null) row.sortOrder = dto.sortOrder;
    if (dto.publicationStatus != null) row.publicationStatus = dto.publicationStatus;
    if (dto.globallyDisabled != null) row.globallyDisabled = dto.globallyDisabled;
    if (dto.listing) {
      const listing = { ...row.listing, ...dto.listing };
      if (listing.functionDefinition) {
        this.assertFunctionDef(listing.functionDefinition);
      }
      row.listing = listing;
    }
    await this.registry.save(row);
    this.plugins.invalidateAll();
    return this.getPlugin(row.id);
  }

  async publish(id: string) {
    return this.update(id, { publicationStatus: PluginPublicationStatus.PUBLISHED });
  }

  async unpublish(id: string) {
    return this.update(id, { publicationStatus: PluginPublicationStatus.UNPUBLISHED });
  }

  async archive(id: string) {
    return this.update(id, { publicationStatus: PluginPublicationStatus.ARCHIVED });
  }

  async setGlobalDisable(id: string, disabled: boolean) {
    return this.update(id, { globallyDisabled: disabled });
  }

  async listInstallations(id: string) {
    const plugin = await this.registry.findOne({ where: { id } });
    if (!plugin) {
      throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Plugin not found' });
    }
    const rows = await this.installations.find({
      where: { pluginId: id },
      order: { updatedAt: 'DESC' },
      take: 100,
    });
    const businessIds = [...new Set(rows.map((r) => r.businessId))];
    const businesses = businessIds.length
      ? await this.businesses.find({ where: { id: In(businessIds) } })
      : [];
    const nameById = new Map(businesses.map((b) => [b.id, b.name]));
    return rows
      .filter((r) => r.status !== PluginInstallationStatus.UNINSTALLED)
      .map((r) => ({
        businessId: r.businessId,
        businessName: nameById.get(r.businessId) ?? '—',
        status: r.status,
        updatedAt: r.updatedAt,
      }));
  }

  private toAdminDto(row: PluginRegistry) {
    return {
      id: row.id,
      slug: row.slug,
      handlerId: row.handlerId,
      name: row.name,
      shortDescription: row.shortDescription,
      longDescription: row.longDescription,
      listing: row.listing,
      publicationStatus: row.publicationStatus,
      globallyDisabled: row.globallyDisabled,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private assertFunctionDef(def: PluginFunctionDefinition): void {
    if (!validateFunctionDefinition(def)) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Invalid function definition',
      });
    }
  }
}