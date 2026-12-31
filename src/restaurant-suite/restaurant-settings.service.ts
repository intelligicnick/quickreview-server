import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Location } from '../locations/location.entity';
import { MANAGER_ROLES } from '../members/member-role.enum';
import { MembersService } from '../members/members.service';
import { PluginInstallationStatus } from '../plugins/enums/plugin-installation-status.enum';
import { BusinessPluginInstallation } from '../plugins/entities/business-plugin-installation.entity';
import { PluginRegistry } from '../plugins/entities/plugin-registry.entity';
import { getPluginHandler } from '../plugins/plugin-handler.registry';
import type { BusinessPluginConfig } from '../plugins/plugin-listing.types';
import { User } from '../users/user.entity';
import { parseRestaurantConfig } from './restaurant-config.types';
import type { RestaurantModuleId } from './restaurant-module-ids';
import { RESTAURANT_SUITE_SLUG } from './restaurant-module-ids';
import { RestaurantSuiteAccessService } from './restaurant-suite-access.service';
import { RESTAURANT_SUITE_USAGE_GUIDE } from './restaurant-suite-usage';
import { PluginsService } from '../plugins/plugins.service';

@Injectable()
export class RestaurantSettingsService {
  constructor(
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    @InjectRepository(PluginRegistry) private readonly registry: Repository<PluginRegistry>,
    @InjectRepository(BusinessPluginInstallation)
    private readonly installations: Repository<BusinessPluginInstallation>,
    private readonly members: MembersService,
    private readonly access: RestaurantSuiteAccessService,
    private readonly plugins: PluginsService,
  ) {}

  async getStatus(user: User, locationId: string) {
    const location = await this.loc(user, locationId);
    const config = await this.access.getSuiteConfigForLocation(locationId);
    return {
      active: Boolean(config),
      modules: config?.modules ?? {},
      settings: config?.settings ?? {},
      locationId,
      businessId: location.businessId,
      usageGuide: RESTAURANT_SUITE_USAGE_GUIDE,
    };
  }

  async setModule(user: User, locationId: string, moduleId: RestaurantModuleId, enabled: boolean) {
    const location = await this.loc(user, locationId);
    const plugin = await this.registry.findOne({ where: { slug: RESTAURANT_SUITE_SLUG } });
    if (!plugin) return { ok: false };
    const row = await this.installations.findOne({
      where: { businessId: location.businessId, pluginId: plugin.id },
    });
    if (!row || row.status !== PluginInstallationStatus.ACTIVE) {
      return { ok: false, reason: 'Plugin not active' };
    }
    const parsed = parseRestaurantConfig(row.config);
    const modules = await this.access.setModule(parsed.modules, moduleId, enabled);
    const handler = getPluginHandler(plugin.handlerId);
    const schema = plugin.listing.configSchema ?? handler.defaultConfigSchema;
    const next: BusinessPluginConfig = handler.validateConfig(
      { ...row.config, modules },
      schema,
    ) as BusinessPluginConfig;
    row.config = next;
    await this.installations.save(row);
    this.plugins.invalidateBusiness(location.businessId);
    return { ok: true, modules };
  }

  private async loc(user: User, locationId: string) {
    const location = await this.locations.findOne({ where: { id: locationId } });
    if (!location) throw new Error('Location not found');
    await this.members.assertMember(user, location.businessId, MANAGER_ROLES);
    return location;
  }
}