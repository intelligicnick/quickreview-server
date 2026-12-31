import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { Location } from '../locations/location.entity';
import { MembersService } from '../members/members.service';
import { Plan } from '../platform/entities/plan.entity';
import { Subscription } from '../platform/entities/subscription.entity';
import { SubscriptionStatus } from '../platform/enums/subscription-status.enum';
import { User } from '../users/user.entity';
import { resolveConfigForLocation } from './config-validate';
import { PluginInstallationStatus } from './enums/plugin-installation-status.enum';
import { PluginPublicationStatus } from './enums/plugin-publication-status.enum';
import type { PluginSurface } from './function-catalog';
import { PLUGIN_SURFACES } from './function-catalog';
import { BusinessPluginInstallation } from './entities/business-plugin-installation.entity';
import { PluginRegistry } from './entities/plugin-registry.entity';
import { getPluginHandler } from './plugin-handler.registry';
import type { BusinessPluginConfig, PluginListingJson } from './plugin-listing.types';
import { pluginsEnabled } from './plugins-enabled';
import { RESTAURANT_SUITE_SLUG } from '../restaurant-suite/restaurant-module-ids';
import { BusinessCategory } from '../catalog/business-category.enum';

const CACHE_TTL_MS = 60_000;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

type CachedBusinessPlugins = {
  expiresAt: number;
  active: ActiveRow[];
};

type ActiveRow = {
  slug: string;
  pluginId: string;
  handlerId: string;
  config: BusinessPluginConfig;
  listing: PluginListingJson;
};

@Injectable()
export class PluginsService {
  private readonly businessCache = new Map<string, CachedBusinessPlugins>();

  constructor(
    @InjectRepository(PluginRegistry) private readonly registry: Repository<PluginRegistry>,
    @InjectRepository(BusinessPluginInstallation)
    private readonly installations: Repository<BusinessPluginInstallation>,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    @InjectRepository(Subscription) private readonly subscriptions: Repository<Subscription>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    private readonly members: MembersService,
    private readonly config: ConfigService,
  ) {}

  invalidateBusiness(businessId: string): void {
    this.businessCache.delete(businessId);
  }

  invalidateAll(): void {
    this.businessCache.clear();
  }

  async assertMember(user: User, businessId: string): Promise<void> {
    await this.members.assertMember(user, businessId);
  }

  private async loadActiveRows(businessId: string): Promise<ActiveRow[]> {
    if (!pluginsEnabled()) return [];
    const hit = this.businessCache.get(businessId);
    if (hit && hit.expiresAt > Date.now()) return hit.active;

    const installs = await this.installations.find({
      where: { businessId },
      relations: { plugin: true },
    });
    const active: ActiveRow[] = [];
    for (const row of installs) {
      if (row.status !== PluginInstallationStatus.ACTIVE) continue;
      const plugin = row.plugin;
      if (!plugin || plugin.globallyDisabled) continue;
      if (plugin.publicationStatus === PluginPublicationStatus.ARCHIVED) continue;
      active.push({
        slug: plugin.slug,
        pluginId: plugin.id,
        handlerId: plugin.handlerId,
        config: row.config ?? {},
        listing: plugin.listing,
      });
    }
    this.businessCache.set(businessId, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      active,
    });
    return active;
  }

  private async pricingAllowed(
    businessId: string,
    listing: PluginListingJson,
  ): Promise<boolean> {
    const pricing = listing.pricing ?? { kind: 'free' as const };
    if (pricing.kind === 'free') return true;
    if (pricing.kind === 'businessAllowList') {
      return (pricing.businessIds ?? []).includes(businessId);
    }
    if (pricing.kind === 'planCodes') {
      const codes = pricing.planCodes ?? [];
      if (codes.length === 0) return false;
      const locs = await this.locations.find({
        where: { businessId },
        select: ['id'],
        take: 50,
      });
      const today = todayIso();
      for (const loc of locs) {
        const subs = await this.subscriptions.find({
          where: {
            locationId: loc.id,
            status: SubscriptionStatus.ACTIVE,
          },
          relations: { plan: true },
        });
        for (const sub of subs) {
          if (sub.endDate < today || sub.startDate > today) continue;
          const code = sub.plan?.code;
          if (code && codes.includes(code)) return true;
        }
      }
      return false;
    }
    return true;
  }

  async listStore(
    user: User,
    businessId: string,
    q?: string,
    category?: string,
  ) {
    await this.assertMember(user, businessId);
    if (!pluginsEnabled()) return [];

    const rows = await this.registry.find({
      where: {
        publicationStatus: PluginPublicationStatus.PUBLISHED,
        globallyDisabled: false,
      },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });

    const installs = await this.installations.find({ where: { businessId } });
    const installByPlugin = new Map(installs.map((i) => [i.pluginId, i]));

    const needle = q?.trim().toLowerCase();
    const out = [];
    for (const row of rows) {
      if (row.publicationStatus === PluginPublicationStatus.ARCHIVED) continue;
      if (!(await this.pricingAllowed(businessId, row.listing))) continue;
      if (!(await this.meetsCategoryEligibility(businessId, row.listing))) continue;
      if (category && row.listing.category !== category) continue;
      if (needle) {
        const hay = `${row.name} ${row.shortDescription} ${row.slug}`.toLowerCase();
        if (!hay.includes(needle)) continue;
      }
      const inst = installByPlugin.get(row.id);
      out.push(this.toStoreCard(row, inst));
    }
    return out;
  }

  async listMine(user: User, businessId: string) {
    await this.assertMember(user, businessId);
    const installs = await this.installations.find({
      where: { businessId },
      relations: { plugin: true },
      order: { updatedAt: 'DESC' },
    });
    return installs
      .filter((i) => i.status !== PluginInstallationStatus.UNINSTALLED)
      .map((i) => ({
        slug: i.plugin.slug,
        pluginId: i.pluginId,
        name: i.plugin.name,
        shortDescription: i.plugin.shortDescription,
        iconUrl: i.plugin.listing.iconUrl ?? null,
        status: i.status,
        config: i.config,
        configSchema:
          i.plugin.listing.configSchema ??
          getPluginHandler(i.plugin.handlerId).defaultConfigSchema,
        publicationStatus: i.plugin.publicationStatus,
        globallyDisabled: i.plugin.globallyDisabled,
        version: i.plugin.listing.version ?? null,
      }));
  }

  async install(user: User, businessId: string, slug: string) {
    await this.assertMember(user, businessId);
    if (!pluginsEnabled()) {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Plugin store is temporarily unavailable',
      });
    }

    const plugin = await this.registry.findOne({ where: { slug } });
    if (!plugin) {
      throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Plugin not found' });
    }
    if (plugin.publicationStatus !== PluginPublicationStatus.PUBLISHED) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'This plugin is not available for installation',
      });
    }
    if (plugin.globallyDisabled) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'This plugin is globally disabled',
      });
    }
    if (!(await this.pricingAllowed(businessId, plugin.listing))) {
      throw new ForbiddenException({
        code: ERROR_CODES.PAYMENT_REQUIRED,
        message: 'Your plan does not include this plugin',
      });
    }
    if (plugin.slug === RESTAURANT_SUITE_SLUG) {
      const eligible = await this.businessHasRestaurantCategory(businessId);
      if (!eligible) {
        throw new ForbiddenException({
          code: ERROR_CODES.FORBIDDEN,
          message: 'Restaurant Suite requires at least one restaurant or bakery location',
        });
      }
    }

    const handler = getPluginHandler(plugin.handlerId);
    const schema = plugin.listing.configSchema ?? handler.defaultConfigSchema;
    const config = handler.validateConfig({}, schema);

    let row = await this.installations.findOne({
      where: { businessId, pluginId: plugin.id },
    });
    if (row && row.status !== PluginInstallationStatus.UNINSTALLED) {
      throw new BadRequestException({
        code: ERROR_CODES.CONFLICT,
        message: 'Plugin is already installed',
      });
    }
    if (!row) {
      row = this.installations.create({
        businessId,
        pluginId: plugin.id,
        status: PluginInstallationStatus.ACTIVE,
        config,
      });
    } else {
      row.status = PluginInstallationStatus.ACTIVE;
      row.config = config;
    }
    await this.installations.save(row);
    this.invalidateBusiness(businessId);
    return { slug: plugin.slug, status: row.status };
  }

  async setActive(user: User, businessId: string, slug: string, active: boolean) {
    await this.assertMember(user, businessId);
    const { row, plugin } = await this.findInstallBySlug(businessId, slug);
    if (plugin.globallyDisabled) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Plugin is globally disabled',
      });
    }
    row.status = active ? PluginInstallationStatus.ACTIVE : PluginInstallationStatus.INACTIVE;
    await this.installations.save(row);
    this.invalidateBusiness(businessId);
    return { slug, status: row.status };
  }

  async updateConfig(user: User, businessId: string, slug: string, raw: unknown) {
    await this.assertMember(user, businessId);
    const { row, plugin } = await this.findInstallBySlug(businessId, slug);
    if (plugin.globallyDisabled) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Plugin is globally disabled',
      });
    }
    const handler = getPluginHandler(plugin.handlerId);
    const schema = plugin.listing.configSchema ?? handler.defaultConfigSchema;
    row.config = handler.validateConfig(raw, schema) as BusinessPluginConfig;
    await this.installations.save(row);
    this.invalidateBusiness(businessId);
    return { slug, config: row.config };
  }

  async uninstall(user: User, businessId: string, slug: string, purgeData: boolean) {
    await this.assertMember(user, businessId);
    const { row, plugin } = await this.findInstallBySlug(businessId, slug);
    const handler = getPluginHandler(plugin.handlerId);
    if (handler.onUninstall) {
      await handler.onUninstall({ purge: purgeData });
    }
    row.status = PluginInstallationStatus.UNINSTALLED;
    if (purgeData) {
      const schema = plugin.listing.configSchema ?? handler.defaultConfigSchema;
      row.config = handler.validateConfig({}, schema) as BusinessPluginConfig;
    }
    await this.installations.save(row);
    this.invalidateBusiness(businessId);
    return { slug, status: row.status };
  }

  async getContrib(
    user: User,
    businessId: string,
    surfaceRaw: string,
    locationId?: string,
  ): Promise<Record<string, unknown>[]> {
    await this.assertMember(user, businessId);
    if (!pluginsEnabled()) return [];
    if (!PLUGIN_SURFACES.includes(surfaceRaw as PluginSurface)) return [];

    const surface = surfaceRaw as PluginSurface;
    const active = await this.loadActiveRows(businessId);
    if (active.length === 0) return [];

    let locationName: string | undefined;
    let link: string | undefined;
    if (locationId) {
      const loc = await this.locations.findOne({
        where: { id: locationId, businessId },
      });
      if (!loc) {
        throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Location not found' });
      }
      locationName = loc.name;
      if (loc.reviewCode) {
        const appUrl = this.config.get<string>('APP_URL') ?? 'http://localhost:5173';
        link = `${appUrl.replace(/\/$/, '')}/r/${loc.reviewCode}`;
      }
    }

    const out: Record<string, unknown>[] = [];
    for (const row of active) {
      const handler = getPluginHandler(row.handlerId);
      if (!handler.supportedSurfaces.includes(surface)) continue;
      const merged = resolveConfigForLocation(row.config, locationId);
      const payload = handler.getContrib(merged, surface, {
        businessId,
        locationId,
        locationName,
        link,
      });
      if (payload) {
        out.push({ slug: row.slug, ...payload });
      }
    }
    return out;
  }

  async getPluginDetailForStore(user: User, businessId: string, slug: string) {
    await this.assertMember(user, businessId);
    const plugin = await this.registry.findOne({ where: { slug } });
    if (!plugin || plugin.publicationStatus !== PluginPublicationStatus.PUBLISHED) {
      throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Plugin not found' });
    }
    const inst = await this.installations.findOne({
      where: { businessId, pluginId: plugin.id },
    });
    return this.toStoreCard(plugin, inst, true);
  }

  async installationCount(pluginId: string): Promise<number> {
    return this.installations.count({
      where: {
        pluginId,
        status: In([
          PluginInstallationStatus.ACTIVE,
          PluginInstallationStatus.INACTIVE,
          PluginInstallationStatus.INSTALLED,
        ]),
      },
    });
  }

  private async findInstallBySlug(businessId: string, slug: string) {
    const plugin = await this.registry.findOne({ where: { slug } });
    if (!plugin) {
      throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Plugin not found' });
    }
    const row = await this.installations.findOne({
      where: { businessId, pluginId: plugin.id },
    });
    if (
      !row ||
      row.status === PluginInstallationStatus.UNINSTALLED
    ) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Plugin is not installed',
      });
    }
    return { row, plugin };
  }

  private async meetsCategoryEligibility(
    businessId: string,
    listing: PluginListingJson,
  ): Promise<boolean> {
    const eligible = listing.eligibleBusinessCategories;
    if (!eligible?.length) return true;
    const count = await this.locations
      .createQueryBuilder('l')
      .where('l.businessId = :businessId', { businessId })
      .andWhere('l.businessCategory IN (:...cats)', { cats: eligible })
      .getCount();
    return count > 0;
  }

  private async businessHasRestaurantCategory(businessId: string): Promise<boolean> {
    const count = await this.locations
      .createQueryBuilder('l')
      .where('l.businessId = :businessId', { businessId })
      .andWhere('l.businessCategory IN (:...cats)', {
        cats: [BusinessCategory.RESTAURANT, BusinessCategory.BAKERY],
      })
      .getCount();
    return count > 0;
  }

  private toStoreCard(
    plugin: PluginRegistry,
    inst: BusinessPluginInstallation | null | undefined,
    includeLong = false,
  ) {
    const installed =
      inst != null &&
      inst.status !== PluginInstallationStatus.UNINSTALLED;
    return {
      id: plugin.id,
      slug: plugin.slug,
      name: plugin.name,
      shortDescription: plugin.shortDescription,
      longDescription: includeLong ? plugin.longDescription : undefined,
      listing: plugin.listing,
      installed,
      installationStatus: installed ? inst!.status : null,
      version: plugin.listing.version ?? null,
      pricing: plugin.listing.pricing ?? { kind: 'free' },
    };
  }
}