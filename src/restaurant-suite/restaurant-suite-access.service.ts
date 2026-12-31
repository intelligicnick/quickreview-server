import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { BusinessCategory } from '../catalog/business-category.enum';
import { Location } from '../locations/location.entity';
import { PluginInstallationStatus } from '../plugins/enums/plugin-installation-status.enum';
import { BusinessPluginInstallation } from '../plugins/entities/business-plugin-installation.entity';
import { PluginRegistry } from '../plugins/entities/plugin-registry.entity';
import type { BusinessPluginConfig } from '../plugins/plugin-listing.types';
import { pluginsEnabled } from '../plugins/plugins-enabled';
import { assertModuleDeps, moduleDependencies } from './module-deps';
import type { RestaurantModuleId } from './restaurant-module-ids';
import { ALL_RESTAURANT_MODULE_IDS, RESTAURANT_SUITE_SLUG } from './restaurant-module-ids';
import { parseRestaurantConfig, type RestaurantSuiteConfig } from './restaurant-config.types';

const ELIGIBLE_CATEGORIES = new Set<string>([
  BusinessCategory.RESTAURANT,
  BusinessCategory.BAKERY,
]);

@Injectable()
export class RestaurantSuiteAccessService {
  constructor(
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    @InjectRepository(PluginRegistry) private readonly registry: Repository<PluginRegistry>,
    @InjectRepository(BusinessPluginInstallation)
    private readonly installations: Repository<BusinessPluginInstallation>,
  ) {}

  async businessHasEligibleLocation(businessId: string): Promise<boolean> {
    const count = await this.locations
      .createQueryBuilder('l')
      .where('l.businessId = :businessId', { businessId })
      .andWhere('l.businessCategory IN (:...cats)', {
        cats: [BusinessCategory.RESTAURANT, BusinessCategory.BAKERY],
      })
      .getCount();
    return count > 0;
  }

  assertEligibleBusiness(category: string | null | undefined): void {
    if (!category || !ELIGIBLE_CATEGORIES.has(category)) {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Restaurant Suite is only available for restaurant or cafe locations',
      });
    }
  }

  async getSuiteConfigForLocation(locationId: string): Promise<RestaurantSuiteConfig | null> {
    if (!pluginsEnabled()) return null;
    const location = await this.locations.findOne({ where: { id: locationId } });
    if (!location) return null;
    const raw = await this.getActiveRawConfig(location.businessId);
    if (!raw) return null;
    return parseRestaurantConfig(raw);
  }

  async assertModule(locationId: string, moduleId: RestaurantModuleId): Promise<RestaurantSuiteConfig> {
    const config = await this.getSuiteConfigForLocation(locationId);
    if (!config) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Restaurant Suite is not active',
      });
    }
    if (!config.modules[moduleId]) {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: `Module ${moduleId} is not enabled`,
      });
    }
    return config;
  }

  async setModule(
    modules: Record<string, boolean>,
    moduleId: RestaurantModuleId,
    enabled: boolean,
  ): Promise<Record<string, boolean>> {
    const next = { ...modules, [moduleId]: enabled };
    if (enabled) {
      const err = assertModuleDeps(next, moduleId);
      if (err) {
        throw new ForbiddenException({ code: ERROR_CODES.VALIDATION_ERROR, message: err });
      }
    } else {
      for (const mod of ALL_RESTAURANT_MODULE_IDS) {
        if (!next[mod]) continue;
        if (moduleDependencies(mod).includes(moduleId)) {
          throw new ForbiddenException({
            code: ERROR_CODES.VALIDATION_ERROR,
            message: `Disable ${mod} before ${moduleId}`,
          });
        }
      }
    }
    return next;
  }

  private async getActiveRawConfig(businessId: string): Promise<BusinessPluginConfig | null> {
    const plugin = await this.registry.findOne({ where: { slug: RESTAURANT_SUITE_SLUG } });
    if (!plugin || plugin.globallyDisabled) return null;
    const row = await this.installations.findOne({
      where: { businessId, pluginId: plugin.id },
    });
    if (!row || row.status !== PluginInstallationStatus.ACTIVE) return null;
    return row.config ?? {};
  }
}