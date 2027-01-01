import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ERROR_CODES } from '../common/constants';
import { Location } from '../locations/location.entity';
import { locationHoursStatus } from '../locations/location-hours.util';
import { LocationStatus } from '../locations/location-status.enum';
import { MANAGER_ROLES } from '../members/member-role.enum';
import { MembersService } from '../members/members.service';
import { BillingProduct } from '../platform/enums/billing-product.enum';
import { SubscriptionsService } from '../platform/subscriptions.service';
import { User } from '../users/user.entity';
import {
  BUSINESS_CATEGORY_CARDS,
  businessCategoryFromMenuMode,
  catalogCopyForLocation,
  catalogTypeForCategory,
  defaultPriceVariantNames,
  menuImagePlaceholder,
  menuModeForCategory,
  usesCategoryPriceVariants,
  catalogGuestBrowse,
  effectiveCatalogGuestLayout,
  type CatalogGuestLayout,
} from '../catalog/catalog-config';
import { BusinessCategory } from '../catalog/business-category.enum';
import {
  BulkMenuAvailabilityDto,
  CreateMenuCategoryDto,
  CreateMenuItemDto,
  MenuItemsQueryDto,
  QuickCommerceSetupDto,
  ReorderMenuDto,
  UpdateMenuCategoryDto,
  MenuCategoryPriceVariantDto,
  MenuItemExtraDto,
  MenuItemPriceOptionDto,
  MenuItemVariantPriceDto,
  UpdateMenuItemDto,
  UpdateMenuSettingsDto,
} from './dto/menu.dto';
import { MenuCategoryPriceVariant } from './menu-category-price-variant.entity';
import { MenuCategory } from './menu-category.entity';
import { MenuCombo, type MenuComboLineRef } from './menu-combo.entity';
import { MenuOrder, MenuOrderStatus } from './menu-order.entity';
import { MenuItemExtra } from './menu-item-extra.entity';
import { MenuItemPriceOption } from './menu-item-price-option.entity';
import { MenuItemVariantPrice } from './menu-item-variant-price.entity';
import { MenuItem } from './menu-item.entity';
import { itemPricingFields, minVariantPrice } from './menu-pricing.util';
import {
  CATALOG_BANNER_MARKER,
  deleteCatalogBanner,
  deleteMenuPhoto,
  MENU_PHOTO_SLOTS,
  normalizeStoredImageUrls,
  readCatalogBanner,
  readMenuPhoto,
  resolveCatalogBannerUrl,
  resolveMenuImageUrls,
  saveCatalogBanner,
  saveMenuPhoto,
} from './menu-photo.storage';
import { LocationRevisitSettings } from '../revisit/location-revisit-settings.entity';
import { RevisitCustomerNameMode } from '../revisit/revisit.enums';
import { revisitPublicPath } from '../revisit/revisit.util';
import {
  commerceHubPublicFullUrl,
  commerceHubPublicPath,
  menuPublicPath,
  slugifyMenuSlug,
} from './menu.util';
import { copyTabsWithOrders } from './menu-orders-tab';
import { lockMenuItems, menuWriteLock, reorderMenu } from './menu-write';
import type { UploadedImageFile } from '../scan/uploaded-file.type';

function groupById<T>(rows: T[], key: (row: T) => string) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    const bucket = groups.get(id) ?? [];
    bucket.push(row);
    groups.set(id, bucket);
  }
  return groups;
}

@Injectable()
export class MenuService {
  constructor(
    private readonly config: ConfigService,
    private readonly members: MembersService,
    private readonly subscriptions: SubscriptionsService,
    @InjectRepository(MenuCategory) private readonly categories: Repository<MenuCategory>,
    @InjectRepository(MenuItem) private readonly items: Repository<MenuItem>,
    @InjectRepository(MenuCategoryPriceVariant)
    private readonly categoryVariants: Repository<MenuCategoryPriceVariant>,
    @InjectRepository(MenuItemVariantPrice)
    private readonly itemVariantPrices: Repository<MenuItemVariantPrice>,
    @InjectRepository(MenuItemPriceOption)
    private readonly itemPriceOptions: Repository<MenuItemPriceOption>,
    @InjectRepository(MenuItemExtra)
    private readonly itemExtras: Repository<MenuItemExtra>,
    @InjectRepository(Location) private readonly locations: Repository<Location>,
    @InjectRepository(LocationRevisitSettings)
    private readonly revisitSettings: Repository<LocationRevisitSettings>,
  ) {}

  async merchantHub(user: User, locationId: string) {
    const location = await this.getLocationForMember(user, locationId);
    const details = await this.merchantDetails(location);
    return { ...details, categories: await this.loadCategories(locationId) };
  }

  private async merchantDetails(location: Location) {
    const locationId = location.id;
    await this.ensureLegacyQuickCommerceSetup(location);
    const slug = await this.ensureLocationSlug(location);
    const menuAccess = await this.subscriptions.getProductAccess(locationId, BillingProduct.QUICK_MENU);
    const appUrl = this.config.get<string>('APP_URL') ?? 'http://localhost:5173';
    const copy = catalogCopyForLocation(location.businessCategory, location.menuMode);
    const priceVariantScope = this.priceVariantScope(location);
    return {
      locationId,
      locationName: location.name,
      address: location.address,
      phone: location.phone,
      hours: locationHoursStatus(location.opensAt, location.closesAt),
      slug,
      menuMode: location.menuMode,
      businessCategory: location.businessCategory,
      businessSubcategories: location.businessSubcategories ?? [],
      catalogType: location.catalogType,
      needsOnboarding: !location.quickCommerceSetupAt,
      onboardingOptions: BUSINESS_CATEGORY_CARDS,
      copy: {
        ...copy,
        tabs: copyTabsWithOrders(copy.tabs, Boolean(location.menuCartEnabled)),
        guestBrowse: catalogGuestBrowse(copy.presentation),
      },
      priceVariantScope,
      publicPath: commerceHubPublicPath(slug),
      publicUrl: commerceHubPublicFullUrl(appUrl, slug),
      menuUnlocked: menuAccess.unlocked,
      menuAccess,
      imagePlaceholder: menuImagePlaceholder(location.businessCategory, location.menuMode),
      catalogBannerUrl: resolveCatalogBannerUrl(
        appUrl,
        location.id,
        location.catalogBannerUrl,
      ),
      menuCartEnabled: Boolean(location.menuCartEnabled),
      catalogGuestLayout: location.catalogGuestLayout,
      effectiveCatalogGuestLayout: effectiveCatalogGuestLayout(
        location.catalogGuestLayout,
        copy.presentation,
      ),
    };
  }

  async workspace(user: User, locationId: string) {
    const { location, member } = await this.locationMembership(user, locationId);
    const details = await this.merchantDetails(location);
    const canManage = member === null || MANAGER_ROLES.includes(member.role);
    const [rows, stats, newOrders] = await Promise.all([
      this.categories.find({
        where: { locationId },
        relations: { priceVariants: details.priceVariantScope === 'category' },
        order: { sortOrder: 'ASC', id: 'ASC' },
      }),
      this.items.createQueryBuilder('item')
        .select('item.categoryId', 'categoryId')
        .addSelect('COUNT(*)', 'total')
        .addSelect('SUM(CASE WHEN item.isFeatured THEN 1 ELSE 0 END)', 'featured')
        .addSelect('SUM(CASE WHEN item.isAvailable THEN 0 ELSE 1 END)', 'unavailable')
        .where('item.locationId = :locationId', { locationId })
        .groupBy('item.categoryId')
        .getRawMany<{ categoryId: string; total: string; featured: string; unavailable: string }>(),
      canManage ? this.items.manager.countBy(MenuOrder, { locationId, status: MenuOrderStatus.NEW }) : 0,
    ]);
    const counts = { total: 0, featured: 0, unavailable: 0, newOrders };
    const itemCounts = new Map<string, number>();
    for (const stat of stats) {
      itemCounts.set(stat.categoryId, Number(stat.total));
      counts.total += Number(stat.total);
      counts.featured += Number(stat.featured);
      counts.unavailable += Number(stat.unavailable);
    }
    // Small catalogues can share one bounded snapshot across the editor and live preview.
    const items = counts.total > 0 && counts.total <= 100
      ? await this.items.find({ where: { locationId }, order: { sortOrder: 'ASC', id: 'ASC' }, take: 100 })
      : [];
    const byCategory = groupById(items, (item) => item.categoryId);
    const pricing = await this.loadItemPricing(details.priceVariantScope, items.map((item) => item.id));
    const categories = rows.map((row) => {
      const variants = (row.priceVariants ?? []).sort((a, b) => a.sortOrder - b.sortOrder);
      return {
        ...this.categoryFields(row, variants),
        items: (byCategory.get(row.id) ?? []).map((item) => details.priceVariantScope === 'product'
          ? this.serializeItemWithProductOptions(item, pricing.optionsByItem.get(item.id) ?? [])
          : this.serializeItemWithVariants(item, variants, pricing.pricesByItem.get(item.id) ?? [])),
        itemCount: itemCounts.get(row.id) ?? 0,
      };
    });
    return {
      ...details, categories, counts, complete: items.length === counts.total,
      canManage,
    };
  }

  async listItems(user: User, locationId: string, query: MenuItemsQueryDto) {
    const location = await this.getLocationForMember(user, locationId);
    const qb = this.items.createQueryBuilder('item')
      .innerJoin('item.category', 'category', 'category.locationId = :locationId')
      .where('item.locationId = :locationId', { locationId });
    const q = query.q?.trim().toLowerCase();
    if (q) {
      qb.andWhere('(INSTR(LOWER(item.name), :q) > 0 OR INSTR(LOWER(item.description), :q) > 0)', { q });
    }
    if (query.categoryId) qb.andWhere('item.categoryId = :categoryId', { categoryId: query.categoryId });
    if (query.availability) {
      qb.andWhere('item.isAvailable = :available', { available: query.availability === 'available' });
    }
    if (query.featured) qb.andWhere('item.isFeatured = :featured', { featured: query.featured === 'true' });
    if (query.type) qb.andWhere('item.isNonVeg = :nonveg', { nonveg: query.type === 'nonveg' });
    // Only the many-to-one category is joined here; price rows must not multiply the page.
    const [rows, total] = await qb.orderBy('category.sortOrder', 'ASC')
      .addOrderBy('category.id', 'ASC')
      .addOrderBy('item.sortOrder', 'ASC')
      .addOrderBy('item.id', 'ASC')
      .offset((query.page - 1) * query.limit)
      .limit(query.limit)
      .getManyAndCount();
    return { items: await this.serializeFlatItems(location, rows), total };
  }

  async reorder(user: User, locationId: string, dto: ReorderMenuDto) {
    await this.assertManager(user, locationId);
    return this.items.manager.transaction((manager) => reorderMenu(manager, locationId, dto));
  }

  async bulkAvailability(user: User, locationId: string, dto: BulkMenuAvailabilityDto) {
    await this.assertManager(user, locationId);
    return this.items.manager.transaction(async (manager) => {
      await lockMenuItems(manager, locationId, dto.ids);
      await manager.update(MenuItem, { locationId, id: In(dto.ids) }, { isAvailable: dto.isAvailable });
      return { updated: dto.ids.length };
    });
  }

  async uploadItemPhoto(
    user: User,
    locationId: string,
    itemId: string,
    slot: number,
    file: UploadedImageFile,
  ) {
    await this.assertManager(user, locationId);
    if (slot < 0 || slot >= MENU_PHOTO_SLOTS) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Photo slot must be 0 or 1',
      });
    }
    const item = await this.items.findOne({ where: { id: itemId, locationId } });
    if (!item) throw this.notFound('Item not found');
    try {
      await saveMenuPhoto(item.id, slot, file.buffer, file.mimetype);
    } catch (err) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: err instanceof Error ? err.message : 'Could not save image',
      });
    }
    item.imageUrls = this.mergePhotoSlot(
      normalizeStoredImageUrls(item.imageUrls, item.imageUrl),
      slot,
    );
    item.imageUrl = null;
    await this.items.save(item);
    return this.serializeItemResponse(item, locationId);
  }

  async deleteItemPhoto(user: User, locationId: string, itemId: string, slot: number) {
    await this.assertManager(user, locationId);
    if (slot < 0 || slot >= MENU_PHOTO_SLOTS) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Photo slot must be 0 or 1',
      });
    }
    const item = await this.items.findOne({ where: { id: itemId, locationId } });
    if (!item) throw this.notFound('Item not found');
    await deleteMenuPhoto(item.id, slot);
    const marker = slot === 1 ? 'local:1' : 'local:0';
    item.imageUrls = normalizeStoredImageUrls(item.imageUrls, item.imageUrl).filter((row) => row !== marker);
    if (!item.imageUrls.length) item.imageUrl = null;
    await this.items.save(item);
    return this.serializeItemResponse(item, locationId);
  }

  async uploadCatalogBanner(
    user: User,
    locationId: string,
    file: UploadedImageFile,
  ) {
    await this.assertManager(user, locationId);
    const location = await this.getLocationForMember(user, locationId);
    try {
      await saveCatalogBanner(location.id, file.buffer, file.mimetype);
    } catch (err) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: err instanceof Error ? err.message : 'Could not save banner',
      });
    }
    location.catalogBannerUrl = CATALOG_BANNER_MARKER;
    await this.locations.save(location);
    const appUrl = this.config.get<string>('APP_URL') ?? 'http://localhost:5173';
    return {
      catalogBannerUrl: resolveCatalogBannerUrl(appUrl, location.id, location.catalogBannerUrl),
    };
  }

  async deleteCatalogBanner(user: User, locationId: string) {
    await this.assertManager(user, locationId);
    const location = await this.getLocationForMember(user, locationId);
    await deleteCatalogBanner(location.id);
    location.catalogBannerUrl = null;
    await this.locations.save(location);
    return { catalogBannerUrl: null };
  }

  async getCatalogBanner(locationId: string): Promise<{ data: Buffer; mimeType: string } | null> {
    const location = await this.locations.findOne({ where: { id: locationId } });
    if (!location?.catalogBannerUrl || location.catalogBannerUrl !== CATALOG_BANNER_MARKER) {
      return null;
    }
    const data = await readCatalogBanner(locationId);
    if (!data) return null;
    return { data, mimeType: 'image/webp' };
  }

  async getItemPhoto(itemId: string, slot: number): Promise<{ data: Buffer; mimeType: string } | null> {
    if (slot < 0 || slot >= MENU_PHOTO_SLOTS) return null;
    const item = await this.items.findOne({ where: { id: itemId } });
    if (!item) return null;
    const stored = normalizeStoredImageUrls(item.imageUrls, item.imageUrl);
    const marker = slot === 1 ? 'local:1' : 'local:0';
    if (!stored.includes(marker)) return null;
    const data = await readMenuPhoto(itemId, slot);
    if (!data) return null;
    return { data, mimeType: 'image/webp' };
  }

  async completeSetup(user: User, locationId: string, dto: QuickCommerceSetupDto, compact = false) {
    await this.assertManager(user, locationId);
    const location = await this.getLocationForMember(user, locationId);
    const primary = dto.businessCategory;
    const extra = (dto.businessSubcategories ?? []).filter((row) => row !== primary);
    location.businessCategory = primary;
    location.businessSubcategories = extra;
    location.catalogType = catalogTypeForCategory(primary);
    location.menuMode = menuModeForCategory(primary);
    location.quickCommerceSetupAt = new Date();
    await this.locations.save(location);
    if (compact) return { locationId };
    return this.merchantHub(user, locationId);
  }

  async updateSettings(user: User, locationId: string, dto: UpdateMenuSettingsDto, compact = false) {
    await this.assertManager(user, locationId);
    const location = await this.getLocationForMember(user, locationId);
    if (dto.menuMode !== undefined) location.menuMode = dto.menuMode;
    if (dto.menuCartEnabled !== undefined) location.menuCartEnabled = dto.menuCartEnabled;
    if (dto.catalogGuestLayout !== undefined) {
      location.catalogGuestLayout = dto.catalogGuestLayout as CatalogGuestLayout | null;
    }
    if (dto.slug !== undefined) {
      const normalized = slugifyMenuSlug(dto.slug.trim());
      if (!normalized) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Slug must contain letters or numbers',
        });
      }
      location.slug = await this.uniqueLocationSlug(normalized, location.id);
    }
    await this.locations.save(location);
    if (compact) return this.merchantDetails(location);
    return this.merchantHub(user, locationId);
  }

  async createCategory(user: User, locationId: string, dto: CreateMenuCategoryDto) {
    await this.assertManager(user, locationId);
    const maxRow = await this.categories.findOne({
      where: { locationId },
      order: { sortOrder: 'DESC' },
    });
    const location = await this.getLocationForMember(user, locationId);
    const category = await this.categories.save(
      this.categories.create({
        locationId,
        name: dto.name.trim(),
        sortOrder: dto.sortOrder ?? (maxRow?.sortOrder ?? 0) + 1,
      }),
    );
    const variantNames = defaultPriceVariantNames(location.businessCategory, location.menuMode);
    if (variantNames.length) {
      await this.seedCategoryVariants(category.id, variantNames);
    }
    return this.loadCategorySnapshot(locationId, category.id);
  }

  async updateCategory(
    user: User,
    locationId: string,
    categoryId: string,
    dto: UpdateMenuCategoryDto,
    compact = false,
  ) {
    await this.assertManager(user, locationId);
    const category = await this.findCategory(locationId, categoryId);
    if (dto.name !== undefined) category.name = dto.name.trim();
    if (dto.sortOrder !== undefined) category.sortOrder = dto.sortOrder;
    await this.categories.save(category);
    if (dto.priceVariants !== undefined) {
      const location = await this.getLocationForMember(user, locationId);
      if (this.priceVariantScope(location) === 'category') {
        await this.syncCategoryPriceVariants(category.id, dto.priceVariants);
      }
    }
    if (compact) return { id: category.id };
    return this.loadCategorySnapshot(locationId, category.id);
  }

  async deleteCategory(user: User, locationId: string, categoryId: string) {
    await this.assertManager(user, locationId);
    return this.categories.manager.transaction(async (manager) => {
      const where = { id: categoryId, locationId };
      // InnoDB's FK check for a racing insert must wait on the parent row.
      const category = await manager.findOne(MenuCategory, {
        where, select: { id: true }, lock: menuWriteLock(manager),
      });
      if (!category) throw this.notFound('Category not found');
      const result = await manager.createQueryBuilder().delete().from(MenuCategory)
        .where(where)
        .andWhere('NOT EXISTS (SELECT 1 FROM menu_items WHERE categoryId = :categoryId)', { categoryId })
        .execute();
      if (!result.affected) throw new ConflictException('Move or delete the items in this category first.');
      return { deleted: true };
    });
  }

  async createItem(
    user: User,
    locationId: string,
    categoryId: string,
    dto: CreateMenuItemDto,
  ) {
    await this.assertManager(user, locationId);
    const category = await this.findCategory(locationId, categoryId);
    const location = await this.getLocationForMember(user, locationId);
    const scope = this.priceVariantScope(location);
    const maxRow = await this.items.findOne({
      where: { categoryId },
      order: { sortOrder: 'DESC' },
    });
    const item = await this.items.save(
      this.items.create({
        locationId,
        categoryId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        priceInr: dto.priceInr ?? null,
        isNonVeg: dto.isNonVeg ?? false,
        isAvailable: dto.isAvailable ?? true,
        isFeatured: dto.isFeatured ?? false,
        isCombo: dto.isCombo ?? false,
        imageUrl: dto.imageUrl?.trim() || null,
        imageUrls: dto.imageUrls?.slice(0, MENU_PHOTO_SLOTS) ?? [],
        sortOrder: dto.sortOrder ?? (maxRow?.sortOrder ?? 0) + 1,
      }),
    );
    if (!item.imageUrls.length && item.imageUrl) {
      item.imageUrls = [item.imageUrl];
      item.imageUrl = null;
      await this.items.save(item);
    }
    const variants = await this.listCategoryVariants(category.id);
    if (scope === 'product') {
      await this.syncItemPriceOptions(item, dto.itemPriceOptions, dto.priceInr);
    } else {
      await this.applyItemVariantPrices(item, variants, dto.priceInr, dto.variantPrices);
    }
    if (dto.itemExtras !== undefined) {
      await this.syncItemExtras(item, dto.itemExtras);
    }
    const extras = await this.listItemExtras(item.id);
    if (scope === 'product') {
      const options = await this.listItemPriceOptions(item.id);
      return this.serializeItemWithProductOptions(item, options, extras);
    }
    return this.serializeItemWithVariants(item, variants, undefined, extras);
  }

  async updateItem(user: User, locationId: string, itemId: string, dto: UpdateMenuItemDto) {
    await this.assertManager(user, locationId);
    const location = await this.getLocationForMember(user, locationId);
    const scope = this.priceVariantScope(location);
    const item = await this.items.findOne({ where: { id: itemId, locationId } });
    if (!item) throw this.notFound('Item not found');
    if (dto.name !== undefined) item.name = dto.name.trim();
    if (dto.description !== undefined) item.description = dto.description?.trim() || null;
    if (dto.priceInr !== undefined) item.priceInr = dto.priceInr;
    if (dto.isNonVeg !== undefined) item.isNonVeg = dto.isNonVeg;
    if (dto.isAvailable !== undefined) item.isAvailable = dto.isAvailable;
    if (dto.isFeatured !== undefined) item.isFeatured = dto.isFeatured;
    if (dto.isCombo !== undefined) item.isCombo = dto.isCombo;
    if (dto.imageUrl !== undefined) item.imageUrl = dto.imageUrl.trim() || null;
    if (dto.imageUrls !== undefined) {
      item.imageUrls = dto.imageUrls.slice(0, MENU_PHOTO_SLOTS);
      item.imageUrl = null;
    }
    if (dto.sortOrder !== undefined) item.sortOrder = dto.sortOrder;
    await this.items.save(item);
    if (scope === 'product') {
      if (dto.itemPriceOptions !== undefined || dto.priceInr !== undefined || dto.variantPrices !== undefined) {
        await this.syncItemPriceOptions(
          item,
          dto.itemPriceOptions,
          dto.priceInr !== undefined ? dto.priceInr : item.priceInr,
        );
      }
    } else {
      const variants = await this.listCategoryVariants(item.categoryId);
      if (dto.variantPrices !== undefined || dto.priceInr !== undefined) {
        await this.applyItemVariantPrices(
          item,
          variants,
          dto.priceInr !== undefined ? dto.priceInr : item.priceInr,
          dto.variantPrices,
        );
      }
    }
    if (dto.itemExtras !== undefined) {
      await this.syncItemExtras(item, dto.itemExtras);
    }
    const extras = await this.listItemExtras(item.id);
    if (scope === 'product') {
      const options = await this.listItemPriceOptions(item.id);
      return this.serializeItemWithProductOptions(item, options, extras);
    }
    const variants = await this.listCategoryVariants(item.categoryId);
    return this.serializeItemWithVariants(item, variants, undefined, extras);
  }

  async deleteItem(user: User, locationId: string, itemId: string) {
    await this.assertManager(user, locationId);
    return this.items.manager.transaction(async (manager) => {
      await lockMenuItems(manager, locationId, [itemId]);
      const combos = await manager.find(MenuCombo, { where: { locationId }, select: { lines: true } });
      if (combos.some((combo) => combo.lines.some((line) => line.itemId.toLowerCase() === itemId.toLowerCase()))) {
        throw new ConflictException('Remove this item from its combos first.');
      }
      await manager.delete(MenuItem, { id: itemId, locationId });
      return { deleted: true };
    });
  }

  async getPublicHub(slug: string) {
    const normalized = slug.trim().toLowerCase();
    const location = await this.locations.findOne({ where: { slug: normalized } });
    if (!location || location.status !== LocationStatus.ACTIVE) throw this.notFound('Link not found');

    const menuUnlocked = await this.subscriptions.hasActiveProduct(
      location.id,
      BillingProduct.QUICK_MENU,
    );
    const revisitPath = menuUnlocked ? await this.publicQuickRevisitPath(location) : null;

    if (!menuUnlocked && !revisitPath) {
      throw new HttpException(
        {
          code: ERROR_CODES.PAYMENT_REQUIRED,
          message: 'QuickPick is not active for this business',
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    return {
      slug: location.slug!,
      locationName: location.name,
      menu: menuUnlocked ? { path: menuPublicPath(normalized) } : null,
      revisit: revisitPath ? { path: revisitPath } : null,
    };
  }

  async getPublicMenu(slug: string) {
    const normalized = slug.trim().toLowerCase();
    const location = await this.locations.findOne({ where: { slug: normalized } });
    if (!location || location.status !== LocationStatus.ACTIVE) throw this.notFound('Menu not found');
    await this.assertMenuLive(location.id);

    const allCategories = await this.loadCategories(location.id);
    const { categories, unavailableCategories } = this.partitionGuestCategories(allCategories);
    const copy = catalogCopyForLocation(location.businessCategory, location.menuMode);
    const revisitMeta = await this.publicRevisitMeta(location);
    const appUrl = this.config.get<string>('APP_URL') ?? 'http://localhost:5173';
    return {
      slug: location.slug!,
      locationId: location.id,
      locationName: location.name,
      quickRevisitPath: revisitMeta.path,
      revisitCode: revisitMeta.code,
      revisitCustomerNameMode: revisitMeta.customerNameMode,
      address: location.address,
      phone: location.phone,
      hours: locationHoursStatus(location.opensAt, location.closesAt),
      menuMode: location.menuMode,
      businessCategory: location.businessCategory,
      catalogType: location.catalogType,
      presentation: copy.presentation,
      imagePlaceholder: menuImagePlaceholder(location.businessCategory, location.menuMode),
      catalogBannerUrl: resolveCatalogBannerUrl(appUrl, location.id, location.catalogBannerUrl),
      priceVariantScope: usesCategoryPriceVariants(location.businessCategory, location.menuMode)
        ? 'category'
        : 'product',
      copy: {
        pageTitle: copy.pageTitle,
        showVegBadge: copy.showVegBadge,
        guestBrowse: catalogGuestBrowse(copy.presentation),
        featuredTabLabel:
          copy.tabs.find((tab) => tab.id === 'featured')?.label ?? "Today's Special",
        comboTabLabel:
          copy.tabs.find((tab) => tab.id === 'bundles')?.label ?? 'Combos',
        unavailableSectionLabel:
          copy.tabs.find((tab) => tab.id === 'unavailable')?.label ?? 'Not available',
        unavailableItemLabel: copy.unavailableItem,
      },
      menuCartEnabled: Boolean(location.menuCartEnabled),
      catalogGuestLayout: effectiveCatalogGuestLayout(
        location.catalogGuestLayout,
        copy.presentation,
      ),
      categories,
      unavailableCategories,
    };
  }

  private partitionGuestCategories<
    T extends { items: Array<{ isAvailable: boolean }> },
  >(all: T[]): { categories: T[]; unavailableCategories: T[] } {
    const categories = all
      .map((category) => ({
        ...category,
        items: category.items.filter((item) => item.isAvailable),
      }))
      .filter((category) => category.items.length > 0) as T[];
    const unavailableCategories = all
      .map((category) => ({
        ...category,
        items: category.items.filter((item) => !item.isAvailable),
      }))
      .filter((category) => category.items.length > 0) as T[];
    return { categories, unavailableCategories };
  }

  private async ensureLegacyQuickCommerceSetup(location: Location): Promise<void> {
    if (location.quickCommerceSetupAt) return;
    const count = await this.categories.count({ where: { locationId: location.id } });
    if (count === 0) return;
    location.businessCategory = businessCategoryFromMenuMode(location.menuMode);
    location.catalogType = catalogTypeForCategory(location.businessCategory);
    location.quickCommerceSetupAt = location.createdAt ?? new Date();
    await this.locations.save(location);
  }

  /** Flat item lookup for combo pricing. */
  async comboCatalog(locationId: string, lines: MenuComboLineRef[]) {
    const ids = [...new Set(lines.map((line) => line.itemId))];
    if (!ids.length) return new Map<string, never>();
    const location = await this.locations.findOneByOrFail({ id: locationId });
    const rows = await this.items.findBy({ locationId, id: In(ids) });
    const items = await this.serializeFlatItems(location, rows);
    return new Map(items.map((item) => [item.id, item]));
  }

  async exportCatalogItems(locationId: string) {
    const categories = await this.loadCategories(locationId);
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        isAvailable: boolean;
        priceInr: number | null;
        displayPriceInr?: number | null;
        variantPrices?: { variantId: string; priceInr: number }[];
        priceVariants?: { id: string; name: string }[];
        extras?: { id: string; name: string; priceInr: number }[];
      }
    >();
    for (const category of categories) {
      for (const item of category.items) {
        map.set(item.id, item);
      }
    }
    return map;
  }

  private async loadCategories(locationId: string, opts?: { hideUnavailable?: boolean; categoryId?: string }) {
    const location = await this.locations.findOne({ where: { id: locationId } });
    const scope = location ? this.priceVariantScope(location) : 'product';
    const rows = await this.categories.find({
      where: opts?.categoryId ? { locationId, id: opts.categoryId } : { locationId },
      order: { sortOrder: 'ASC' },
      relations: { items: true, priceVariants: scope === 'category' ? true : false },
    });
    const itemIds = rows.flatMap((category) => (category.items ?? []).map((item) => item.id));
    const { pricesByItem, optionsByItem, extrasByItem } = await this.loadItemPricing(scope, itemIds);
    const serialized = rows.map((category) => {
      const variants =
        scope === 'category'
          ? [...(category.priceVariants ?? [])].sort((a, b) => a.sortOrder - b.sortOrder)
          : [];
      let items = [...(category.items ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
      if (opts?.hideUnavailable) {
        items = items.filter((item) => item.isAvailable);
      }
      return {
        ...this.categoryFields(category, variants),
        items: items.map((item) => {
          const extras = extrasByItem.get(item.id) ?? [];
          return scope === 'product'
            ? this.serializeItemWithProductOptions(item, optionsByItem.get(item.id) ?? [], extras)
            : this.serializeItemWithVariants(item, variants, pricesByItem.get(item.id) ?? [], extras);
        }),
      };
    });
    if (opts?.hideUnavailable) {
      return serialized.filter((category) => category.items.length > 0);
    }
    return serialized;
  }

  private async serializeFlatItems(location: Location, rows: MenuItem[]) {
    if (!rows.length) return [];
    const scope = this.priceVariantScope(location);
    const [pricing, variants] = await Promise.all([
      this.loadItemPricing(scope, rows.map((row) => row.id)),
      scope === 'category'
        ? this.categoryVariants.find({
            where: { categoryId: In([...new Set(rows.map((row) => row.categoryId))]) },
            order: { sortOrder: 'ASC' },
          })
        : [],
    ]);
    const byCategory = groupById(variants, (row) => row.categoryId);
    return rows.map((item) => {
      const extras = pricing.extrasByItem.get(item.id) ?? [];
      return scope === 'product'
        ? this.serializeItemWithProductOptions(item, pricing.optionsByItem.get(item.id) ?? [], extras)
        : this.serializeItemWithVariants(
            item,
            byCategory.get(item.categoryId) ?? [],
            pricing.pricesByItem.get(item.id) ?? [],
            extras,
          );
    });
  }

  private async loadItemPricing(scope: 'category' | 'product', itemIds: string[]) {
    const priceRows =
      scope === 'category' && itemIds.length
        ? await this.itemVariantPrices.find({ where: { itemId: In(itemIds) } })
        : [];
    const optionRows =
      scope === 'product' && itemIds.length
        ? await this.itemPriceOptions.find({
            where: { itemId: In(itemIds) },
            order: { sortOrder: 'ASC' },
          })
        : [];
    const extraRows = itemIds.length
      ? await this.itemExtras.find({
          where: { itemId: In(itemIds) },
          order: { sortOrder: 'ASC' },
        })
      : [];
    return {
      pricesByItem: groupById(priceRows, (row) => row.itemId),
      optionsByItem: groupById(optionRows, (row) => row.itemId),
      extrasByItem: groupById(extraRows, (row) => row.itemId),
    };
  }

  private async loadCategorySnapshot(locationId: string, categoryId: string) {
    const [match] = await this.loadCategories(locationId, { categoryId });
    if (!match) throw this.notFound('Category not found');
    return match;
  }

  private categoryFields(category: MenuCategory, variants: MenuCategoryPriceVariant[]) {
    return {
      id: category.id,
      name: category.name,
      sortOrder: category.sortOrder,
      priceVariants: variants.map(({ id, name, sortOrder }) => ({ id, name, sortOrder })),
    };
  }

  private serializeItemExtras(rows: MenuItemExtra[]) {
    return rows.map((row) => ({ id: row.id, name: row.name, priceInr: row.priceInr }));
  }

  private serializeItemWithVariants(
    item: MenuItem,
    variants: MenuCategoryPriceVariant[],
    stored?: MenuItemVariantPrice[],
    extras: MenuItemExtra[] = [],
  ) {
    const variantPrices = (stored ?? []).map((row) => ({
      variantId: row.variantId,
      priceInr: row.priceInr,
    }));
    const serializedVariants = variants.map((row) => ({
      id: row.id,
      name: row.name,
      sortOrder: row.sortOrder,
    }));
    const pricing = itemPricingFields(item.priceInr, serializedVariants, variantPrices);
    const images = resolveMenuImageUrls(this.appBaseUrl(), item.id, item.imageUrls, item.imageUrl);
    return {
      id: item.id,
      categoryId: item.categoryId,
      name: item.name,
      description: item.description,
      priceInr: item.priceInr,
      isNonVeg: item.isNonVeg,
      isAvailable: item.isAvailable,
      isFeatured: item.isFeatured,
      isCombo: item.isCombo,
      imageUrl: images[0] ?? null,
      imageUrls: images,
      sortOrder: item.sortOrder,
      ...pricing,
      extras: this.serializeItemExtras(extras),
    };
  }

  private serializeItemWithProductOptions(
    item: MenuItem,
    options: MenuItemPriceOption[],
    extras: MenuItemExtra[] = [],
  ) {
    const serializedVariants = options.map((row) => ({
      id: row.id,
      name: row.name,
      sortOrder: row.sortOrder,
    }));
    const variantPrices = options.map((row) => ({
      variantId: row.id,
      priceInr: row.priceInr,
    }));
    const pricing = itemPricingFields(item.priceInr, serializedVariants, variantPrices);
    const images = resolveMenuImageUrls(this.appBaseUrl(), item.id, item.imageUrls, item.imageUrl);
    return {
      id: item.id,
      categoryId: item.categoryId,
      name: item.name,
      description: item.description,
      priceInr: item.priceInr,
      isNonVeg: item.isNonVeg,
      isAvailable: item.isAvailable,
      isFeatured: item.isFeatured,
      isCombo: item.isCombo,
      imageUrl: images[0] ?? null,
      imageUrls: images,
      sortOrder: item.sortOrder,
      priceVariants: serializedVariants,
      ...pricing,
      extras: this.serializeItemExtras(extras),
    };
  }

  private async serializeItemResponse(item: MenuItem, locationId: string) {
    const location = await this.locations.findOne({ where: { id: locationId } });
    const scope = location ? this.priceVariantScope(location) : 'category';
    const extras = await this.listItemExtras(item.id);
    if (scope === 'product') {
      const options = await this.listItemPriceOptions(item.id);
      return this.serializeItemWithProductOptions(item, options, extras);
    }
    const variants = await this.listCategoryVariants(item.categoryId);
    const prices = await this.itemVariantPrices.find({ where: { itemId: item.id } });
    return this.serializeItemWithVariants(item, variants, prices, extras);
  }

  private priceVariantScope(location: Location): 'category' | 'product' {
    return usesCategoryPriceVariants(location.businessCategory, location.menuMode) ? 'category' : 'product';
  }

  private async listItemPriceOptions(itemId: string): Promise<MenuItemPriceOption[]> {
    return this.itemPriceOptions.find({
      where: { itemId },
      order: { sortOrder: 'ASC' },
    });
  }

  private async listItemExtras(itemId: string): Promise<MenuItemExtra[]> {
    return this.itemExtras.find({
      where: { itemId },
      order: { sortOrder: 'ASC' },
    });
  }

  private async syncItemExtras(item: MenuItem, incoming: MenuItemExtraDto[] | undefined): Promise<void> {
    if (incoming === undefined) return;

    const trimmed = incoming
      .map((row, index) => ({
        id: row.id,
        name: row.name.trim(),
        priceInr: row.priceInr,
        sortOrder: index,
      }))
      .filter((row) => row.name);

    if (!trimmed.length) {
      await this.itemExtras.delete({ itemId: item.id });
      return;
    }
    if (trimmed.length > 20) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'At most 20 customize options per item',
      });
    }

    const names = new Set(trimmed.map((row) => row.name.toLowerCase()));
    if (names.size !== trimmed.length) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Each customize option name must be unique on this item',
      });
    }
    for (const row of trimmed) {
      if (!Number.isFinite(row.priceInr) || row.priceInr < 0) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Each customize option needs a non-negative price',
        });
      }
    }

    const existing = await this.listItemExtras(item.id);
    const keepIds = new Set(trimmed.filter((row) => row.id).map((row) => row.id!));
    for (const row of existing) {
      if (!keepIds.has(row.id)) {
        await this.itemExtras.delete({ id: row.id });
      }
    }
    for (const row of trimmed) {
      if (row.id) {
        const match = existing.find((v) => v.id === row.id);
        if (match) {
          match.name = row.name;
          match.sortOrder = row.sortOrder;
          match.priceInr = row.priceInr;
          await this.itemExtras.save(match);
          continue;
        }
      }
      await this.itemExtras.save(
        this.itemExtras.create({
          itemId: item.id,
          name: row.name,
          sortOrder: row.sortOrder,
          priceInr: row.priceInr,
        }),
      );
    }
  }

  private async syncItemPriceOptions(
    item: MenuItem,
    incoming: MenuItemPriceOptionDto[] | undefined,
    priceInr: number | null | undefined,
  ): Promise<void> {
    if (incoming === undefined) {
      if (priceInr !== undefined) {
        item.priceInr = priceInr;
        await this.items.save(item);
      }
      return;
    }

    const trimmed = incoming
      .map((row, index) => ({
        id: row.id,
        name: row.name.trim(),
        priceInr: row.priceInr,
        sortOrder: index,
      }))
      .filter((row) => row.name);

    if (!trimmed.length) {
      await this.itemPriceOptions.delete({ itemId: item.id });
      if (priceInr !== undefined) item.priceInr = priceInr;
      await this.items.save(item);
      return;
    }

    const names = new Set(trimmed.map((row) => row.name.toLowerCase()));
    if (names.size !== trimmed.length) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Each variation name must be unique on this product',
      });
    }
    for (const row of trimmed) {
      if (!Number.isFinite(row.priceInr) || row.priceInr < 0) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Each variation needs a non-negative price',
        });
      }
    }

    const existing = await this.listItemPriceOptions(item.id);
    const keepIds = new Set(trimmed.filter((row) => row.id).map((row) => row.id!));
    for (const row of existing) {
      if (!keepIds.has(row.id)) {
        await this.itemPriceOptions.delete({ id: row.id });
      }
    }
    for (const row of trimmed) {
      if (row.id) {
        const match = existing.find((v) => v.id === row.id);
        if (match) {
          match.name = row.name;
          match.sortOrder = row.sortOrder;
          match.priceInr = row.priceInr;
          await this.itemPriceOptions.save(match);
          continue;
        }
      }
      await this.itemPriceOptions.save(
        this.itemPriceOptions.create({
          itemId: item.id,
          name: row.name,
          sortOrder: row.sortOrder,
          priceInr: row.priceInr,
        }),
      );
    }

    const min = Math.min(...trimmed.map((row) => row.priceInr));
    item.priceInr = min;
    await this.items.save(item);
  }

  private appBaseUrl(): string {
    return this.config.get<string>('APP_URL') ?? 'http://localhost:5173';
  }

  private mergePhotoSlot(stored: string[], slot: number): string[] {
    const slots: (string | null)[] = [null, null];
    for (const ref of stored) {
      if (ref === 'local:0') slots[0] = ref;
      else if (ref === 'local:1') slots[1] = ref;
      else if (!slots[0]) slots[0] = ref;
      else if (!slots[1]) slots[1] = ref;
    }
    slots[slot] = slot === 1 ? 'local:1' : 'local:0';
    return slots.filter((row): row is string => Boolean(row));
  }

  private async listCategoryVariants(categoryId: string): Promise<MenuCategoryPriceVariant[]> {
    return this.categoryVariants.find({
      where: { categoryId },
      order: { sortOrder: 'ASC' },
    });
  }

  private async seedCategoryVariants(categoryId: string, names: string[]): Promise<void> {
    for (let i = 0; i < names.length; i++) {
      await this.categoryVariants.save(
        this.categoryVariants.create({
          categoryId,
          name: names[i]!.trim(),
          sortOrder: i,
        }),
      );
    }
  }

  private async syncCategoryPriceVariants(
    categoryId: string,
    incoming: MenuCategoryPriceVariantDto[],
  ): Promise<void> {
    const trimmed = incoming.map((row, index) => ({
      id: row.id,
      name: row.name.trim(),
      sortOrder: index,
    }));
    const names = new Set(trimmed.map((row) => row.name.toLowerCase()));
    if (names.size !== trimmed.length) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Each price variant name must be unique within the category',
      });
    }
    const existing = await this.listCategoryVariants(categoryId);
    const keepIds = new Set(trimmed.filter((row) => row.id).map((row) => row.id!));
    for (const row of existing) {
      if (!keepIds.has(row.id)) {
        await this.categoryVariants.delete({ id: row.id });
      }
    }
    for (const row of trimmed) {
      if (row.id) {
        const match = existing.find((v) => v.id === row.id);
        if (match) {
          match.name = row.name;
          match.sortOrder = row.sortOrder;
          await this.categoryVariants.save(match);
          continue;
        }
      }
      await this.categoryVariants.save(
        this.categoryVariants.create({
          categoryId,
          name: row.name,
          sortOrder: row.sortOrder,
        }),
      );
    }
  }

  private async applyItemVariantPrices(
    item: MenuItem,
    variants: MenuCategoryPriceVariant[],
    priceInr: number | null | undefined,
    variantPrices?: MenuItemVariantPriceDto[],
  ): Promise<void> {
    if (!variants.length) {
      await this.itemVariantPrices.delete({ itemId: item.id });
      if (priceInr !== undefined) item.priceInr = priceInr;
      await this.items.save(item);
      return;
    }

    const variantIds = new Set(variants.map((row) => row.id));
    const normalized: MenuItemVariantPriceDto[] = [];

    if (variantPrices?.length) {
      for (const row of variantPrices) {
        if (!variantIds.has(row.variantId)) {
          throw new BadRequestException({
            code: ERROR_CODES.VALIDATION_ERROR,
            message: 'Variant price does not belong to this category',
          });
        }
        if (!Number.isFinite(row.priceInr) || row.priceInr < 0) {
          throw new BadRequestException({
            code: ERROR_CODES.VALIDATION_ERROR,
            message: 'Each variant price must be a non-negative number',
          });
        }
        normalized.push(row);
      }
    } else if (variants.length === 1 && priceInr != null && Number.isFinite(priceInr)) {
      normalized.push({ variantId: variants[0]!.id, priceInr });
    } else if (variants.length > 1) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Set a price for each size or portion',
      });
    }

    await this.itemVariantPrices.delete({ itemId: item.id });
    for (const row of normalized) {
      await this.itemVariantPrices.save(
        this.itemVariantPrices.create({
          itemId: item.id,
          variantId: row.variantId,
          priceInr: row.priceInr,
        }),
      );
    }
    const min = minVariantPrice(
      normalized.map((row) => ({ variantId: row.variantId, priceInr: row.priceInr })),
    );
    item.priceInr = min ?? (variants.length === 1 ? priceInr ?? null : item.priceInr);
    await this.items.save(item);
  }

  private async getLocationForMember(user: User, locationId: string): Promise<Location> {
    return (await this.locationMembership(user, locationId)).location;
  }

  private async locationMembership(user: User, locationId: string) {
    const location = await this.locations.findOne({ where: { id: locationId } });
    if (!location) throw this.notFound('Location not found');
    const member = await this.members.assertMember(user, location.businessId);
    return { location, member };
  }

  private async assertManager(user: User, locationId: string): Promise<void> {
    const location = await this.locations.findOne({ where: { id: locationId } });
    if (!location) throw this.notFound('Location not found');
    await this.members.assertMember(user, location.businessId, MANAGER_ROLES);
  }

  private async findCategory(locationId: string, categoryId: string): Promise<MenuCategory> {
    const category = await this.categories.findOne({ where: { id: categoryId, locationId } });
    if (!category) throw this.notFound('Category not found');
    return category;
  }

  private async ensureLocationSlug(location: Location): Promise<string> {
    if (location.slug) return location.slug;
    const base =
      slugifyMenuSlug(location.name) ||
      location.reviewCode?.toLowerCase() ||
      `shop-${location.id.slice(0, 6)}`;
    location.slug = await this.uniqueLocationSlug(base, location.id);
    await this.locations.save(location);
    return location.slug;
  }

  private async uniqueLocationSlug(desired: string, exceptLocationId?: string): Promise<string> {
    const base = desired.toLowerCase();
    for (let i = 0; i < 8; i++) {
      const candidate = i === 0 ? base : `${base}-${i + 1}`;
      const existing = await this.locations.findOne({ where: { slug: candidate } });
      if (!existing || existing.id === exceptLocationId) return candidate;
    }
    return `${base}-${Date.now().toString(36)}`;
  }

  private async publicRevisitMeta(location: Location): Promise<{
    path: string | null;
    code: string | null;
    customerNameMode: 'optional' | 'required' | null;
  }> {
    const settings = await this.revisitSettings.findOne({ where: { locationId: location.id } });
    if (!settings?.enabled) return { path: null, code: null, customerNameMode: null };
    const code = location.reviewCode ?? location.slug;
    if (!code) return { path: null, code: null, customerNameMode: null };
    return {
      path: revisitPublicPath(code),
      code,
      customerNameMode:
        settings.customerNameMode === RevisitCustomerNameMode.REQUIRED ? 'required' : 'optional',
    };
  }

  private async publicQuickRevisitPath(location: Location): Promise<string | null> {
    const meta = await this.publicRevisitMeta(location);
    return meta.path;
  }

  private async assertMenuLive(locationId: string): Promise<void> {
    await this.subscriptions.assertProductLive(locationId, BillingProduct.QUICK_MENU, {
      expired:
        'This catalogue is offline because the QuickPick plan expired. If you own this business, please renew.',
      inactive: 'This page is not published yet. The business needs QuickPick active.',
    });
  }

  private notFound(message: string) {
    return new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message });
  }
}
