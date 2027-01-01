import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'node:path';
import { AuthToken } from '../auth/auth-token.entity';
import { Business } from '../businesses/business.entity';
import { Location } from '../locations/location.entity';
import { BusinessMember } from '../members/business-member.entity';
import { User } from '../users/user.entity';
import { AdminEvent } from '../admin/admin-event.entity';
import { MenuCategoryPriceVariant } from '../menu/menu-category-price-variant.entity';
import { MenuCategory } from '../menu/menu-category.entity';
import { MenuItemVariantPrice } from '../menu/menu-item-variant-price.entity';
import { MenuItemExtra } from '../menu/menu-item-extra.entity';
import { MenuItemPriceOption } from '../menu/menu-item-price-option.entity';
import { MenuItem } from '../menu/menu-item.entity';
import { ConnectLead } from '../connect/connect-lead.entity';
import { ConnectLink } from '../connect/connect-link.entity';
import { ConnectProfile } from '../connect/connect-profile.entity';
import { UserGoogleConnection } from '../google/entities/user-google-connection.entity';
import { LocationGoogleReviewSnapshot } from '../google/location-google-review-snapshot.entity';
import { ReviewEvent } from '../review/review-event.entity';
import { LocationReviewSettings } from '../review/location-review-settings.entity';
import { DesignGeneration } from '../design/design-generation.entity';
import { DesignPoster } from '../design/design-poster.entity';
import { ScannedContact } from '../scan/scanned-contact.entity';
import { PLATFORM_ENTITIES } from '../platform/platform.module';
import { resolveDatabaseUrlFromEnv } from './resolve-database-url';
import { safeMysqlTypeCast } from './safe-mysql-type-cast';
import { LocationRevisitSettings } from '../revisit/location-revisit-settings.entity';
import { RevisitCustomerReward } from '../revisit/revisit-customer-reward.entity';
import { RevisitCustomer } from '../revisit/revisit-customer.entity';
import { RevisitReward } from '../revisit/revisit-reward.entity';
import { RevisitVisit } from '../revisit/revisit-visit.entity';
import { CounterSaleAgent } from '../counter-sale/counter-sale-agent.entity';
import { CounterSaleProvision } from '../counter-sale/counter-sale-provision.entity';
import { CrmWorkspace } from '../crm/crm-workspace.entity';
import { BusinessPluginInstallation } from '../plugins/entities/business-plugin-installation.entity';
import { PluginRegistry } from '../plugins/entities/plugin-registry.entity';
import { MenuOrder } from '../menu/menu-order.entity';
import { MenuCombo } from '../menu/menu-combo.entity';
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
} from '../restaurant-suite/entities';

export const ENTITIES = [
  User,
  AuthToken,
  Business,
  BusinessMember,
  Location,
  ConnectProfile,
  ConnectLink,
  ConnectLead,
  MenuCategory,
  MenuCategoryPriceVariant,
  MenuItemPriceOption,
  MenuItemExtra,
  MenuItem,
  MenuItemVariantPrice,
  MenuOrder,
  MenuCombo,
  UserGoogleConnection,
  LocationGoogleReviewSnapshot,
  AdminEvent,
  ReviewEvent,
  LocationReviewSettings,
  DesignPoster,
  DesignGeneration,
  ScannedContact,
  LocationRevisitSettings,
  RevisitCustomer,
  RevisitVisit,
  RevisitReward,
  RevisitCustomerReward,
  CounterSaleAgent,
  CounterSaleProvision,
  CrmWorkspace,
  PluginRegistry,
  BusinessPluginInstallation,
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
  ...PLATFORM_ENTITIES,
];

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const url = resolveDatabaseUrlFromEnv(process.env);
        const isProd = config.get<string>('NODE_ENV') === 'production';
        if (isProd && !/^mysql:\/\//i.test(url)) {
          throw new Error('DATABASE_URL must resolve to a mysql:// URL in production');
        }
        const syncRequested = config.get<string>('DATABASE_SYNC') === 'true';
        if (isProd && syncRequested) {
          throw new Error('DATABASE_SYNC must not be enabled when NODE_ENV=production');
        }
        const sync = syncRequested && !isProd;
        const migrationsRun = config.get<string>('DATABASE_MIGRATIONS_RUN') === 'true';
        return {
          type: 'mysql',
          url,
          charset: 'utf8mb4',
          entities: ENTITIES,
          synchronize: sync,
          migrations: [join(__dirname, 'migrations/*.{ts,js}')],
          migrationsRun: migrationsRun && !sync,
          logging: config.get<string>('NODE_ENV') === 'development' ? ['error'] : ['error'],
          extra: { typeCast: safeMysqlTypeCast },
        };
      },
    }),
  ],
})
export class DatabaseModule {}
