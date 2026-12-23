import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Business } from '../businesses/business.entity';
import { Location } from '../locations/location.entity';
import { MembersModule } from '../members/members.module';
import { Plan } from '../platform/entities/plan.entity';
import { Subscription } from '../platform/entities/subscription.entity';
import { BusinessPluginInstallation } from './entities/business-plugin-installation.entity';
import { PluginRegistry } from './entities/plugin-registry.entity';
import { PluginsAdminController } from './plugins-admin.controller';
import { PluginsAdminService } from './plugins-admin.service';
import { PluginsBootstrap } from './plugins.bootstrap';
import { PluginsController } from './plugins.controller';
import { PluginsService } from './plugins.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PluginRegistry,
      BusinessPluginInstallation,
      Location,
      Subscription,
      Plan,
      Business,
    ]),
    MembersModule,
  ],
  controllers: [PluginsController, PluginsAdminController],
  providers: [PluginsService, PluginsAdminService, PluginsBootstrap],
  exports: [PluginsService],
})
export class PluginsModule {}