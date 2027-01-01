import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Location } from '../locations/location.entity';
import { MembersModule } from '../members/members.module';
import { PlatformModule } from '../platform/platform.module';
import { MenuCategoryPriceVariant } from './menu-category-price-variant.entity';
import { MenuCategory } from './menu-category.entity';
import { MenuItemExtra } from './menu-item-extra.entity';
import { MenuItemPriceOption } from './menu-item-price-option.entity';
import { MenuItemVariantPrice } from './menu-item-variant-price.entity';
import { MenuItem } from './menu-item.entity';
import { MenuController } from './menu.controller';
import { MenuService } from './menu.service';
import { PublicCommerceHubController } from './public-commerce-hub.controller';
import { PublicMenuController } from './public-menu.controller';
import { LocationRevisitSettings } from '../revisit/location-revisit-settings.entity';
import { CrmModule } from '../crm/crm.module';
import { MenuOrder } from './menu-order.entity';
import { MenuOrderService } from './menu-order.service';
import { MenuCombo } from './menu-combo.entity';
import { MenuComboService } from './menu-combo.service';
import { MenuPricingService } from './menu-pricing.service';
import { MenuOrderPlacementService } from './menu-order-placement.service';
import { RestaurantSuiteModule } from '../restaurant-suite/restaurant-suite.module';

@Module({
  imports: [
    MembersModule,
    PlatformModule,
    CrmModule,
    forwardRef(() => RestaurantSuiteModule),
    TypeOrmModule.forFeature([
      MenuCategory,
      MenuCategoryPriceVariant,
      MenuItem,
      MenuItemVariantPrice,
      MenuItemPriceOption,
      MenuItemExtra,
      Location,
      LocationRevisitSettings,
      MenuOrder,
      MenuCombo,
    ]),
  ],
  controllers: [MenuController, PublicMenuController, PublicCommerceHubController],
  providers: [
    MenuService,
    MenuOrderService,
    MenuComboService,
    MenuPricingService,
    MenuOrderPlacementService,
  ],
  exports: [
    MenuService,
    MenuOrderService,
    MenuComboService,
    MenuOrderPlacementService,
    MenuPricingService,
  ],
})
export class MenuModule {}
