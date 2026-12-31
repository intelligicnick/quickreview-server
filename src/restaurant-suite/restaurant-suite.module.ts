import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Location } from '../locations/location.entity';
import { MembersModule } from '../members/members.module';
import { MenuModule } from '../menu/menu.module';
import { MenuOrder } from '../menu/menu-order.entity';
import { PlatformModule } from '../platform/platform.module';
import { PluginsModule } from '../plugins/plugins.module';
import { BusinessPluginInstallation } from '../plugins/entities/business-plugin-installation.entity';
import { PluginRegistry } from '../plugins/entities/plugin-registry.entity';
import {
  RestaurantItemKitchenSection,
  RestaurantKotEvent,
  RestaurantManagerApproval,
  RestaurantMenuSchedule,
  RestaurantReservation,
  RestaurantSection,
  RestaurantServiceRequest,
  RestaurantSessionBill,
  RestaurantTable,
  RestaurantTableSession,
  RestaurantUpsellRule,
  RestaurantWaitlistEntry,
} from './entities';
import { RestaurantAssistanceService } from './restaurant-assistance.service';
import { RestaurantBillingService } from './restaurant-billing.service';
import { RestaurantController } from './restaurant.controller';
import { RestaurantExtendedService } from './restaurant-extended.service';
import { RestaurantFloorService } from './restaurant-floor.service';
import { RestaurantGuestOrderService } from './restaurant-guest-order.service';
import { RestaurantKotService } from './restaurant-kot.service';
import { RestaurantPublicController } from './restaurant-public.controller';
import { RestaurantSessionsService } from './restaurant-sessions.service';
import { RestaurantSettingsService } from './restaurant-settings.service';
import { RestaurantSuiteAccessService } from './restaurant-suite-access.service';
import { RestaurantTablesService } from './restaurant-tables.service';

@Module({
  imports: [
    MembersModule,
    PlatformModule,
    PluginsModule,
    forwardRef(() => MenuModule),
    TypeOrmModule.forFeature([
      RestaurantSection,
      RestaurantTable,
      RestaurantTableSession,
      RestaurantServiceRequest,
      RestaurantKotEvent,
      RestaurantSessionBill,
      RestaurantItemKitchenSection,
      RestaurantMenuSchedule,
      RestaurantUpsellRule,
      RestaurantReservation,
      RestaurantWaitlistEntry,
      RestaurantManagerApproval,
      Location,
      MenuOrder,
      PluginRegistry,
      BusinessPluginInstallation,
    ]),
  ],
  controllers: [RestaurantController, RestaurantPublicController],
  providers: [
    RestaurantSuiteAccessService,
    RestaurantTablesService,
    RestaurantSessionsService,
    RestaurantGuestOrderService,
    RestaurantFloorService,
    RestaurantAssistanceService,
    RestaurantKotService,
    RestaurantBillingService,
    RestaurantExtendedService,
    RestaurantSettingsService,
  ],
  exports: [RestaurantSuiteAccessService, RestaurantGuestOrderService, RestaurantTablesService],
})
export class RestaurantSuiteModule {}