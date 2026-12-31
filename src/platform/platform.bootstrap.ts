import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { BillingProduct } from './enums/billing-product.enum';
import { MarketplaceCategory } from './entities/marketplace-category.entity';
import { Plan } from './entities/plan.entity';
import { QrProduct } from './entities/qr-product.entity';
import {
  DEFAULT_QR_PRODUCT_SEEDS,
  defaultAssetsForProductName,
  upgradeMarketplaceImageUrl,
} from './marketplace-product-defaults';
import { isTrialPlanCode } from './plan-codes';

const DEFAULT_PLANS: Array<Pick<Plan, 'code' | 'name' | 'product' | 'amountInr' | 'durationDays' | 'sortOrder'>> =
  [
    {
      code: 'quickreview_trial',
      name: 'QuickReview trial',
      product: BillingProduct.QUICK_REVIEW,
      amountInr: 65,
      durationDays: 7,
      sortOrder: 1,
    },
    {
      code: 'quickreview_monthly',
      name: 'QuickReview monthly',
      product: BillingProduct.QUICK_REVIEW,
      amountInr: 499,
      durationDays: 30,
      sortOrder: 2,
    },
    {
      code: 'quickmenu_trial',
      name: 'QuickPick trial',
      product: BillingProduct.QUICK_MENU,
      amountInr: 65,
      durationDays: 7,
      sortOrder: 3,
    },
    {
      code: 'quickmenu_monthly',
      name: 'QuickPick monthly',
      product: BillingProduct.QUICK_MENU,
      amountInr: 399,
      durationDays: 30,
      sortOrder: 6,
    },
    {
      code: 'quickconnect_trial',
      name: 'QuickConnect trial',
      product: BillingProduct.QUICK_CONNECT,
      amountInr: 65,
      durationDays: 7,
      sortOrder: 4,
    },
    {
      code: 'quickconnect_monthly',
      name: 'QuickConnect monthly',
      product: BillingProduct.QUICK_CONNECT,
      amountInr: 299,
      durationDays: 30,
      sortOrder: 5,
    },
    {
      code: 'quickdesign_trial',
      name: 'QuickDesign trial',
      product: BillingProduct.QUICK_DESIGN,
      amountInr: 65,
      durationDays: 7,
      sortOrder: 7,
    },
    {
      code: 'quickdesign_monthly',
      name: 'QuickDesign monthly',
      product: BillingProduct.QUICK_DESIGN,
      amountInr: 499,
      durationDays: 30,
      sortOrder: 8,
    },
    {
      code: 'quickscan_trial',
      name: 'QuickScan trial',
      product: BillingProduct.QUICK_SCAN,
      amountInr: 65,
      durationDays: 7,
      sortOrder: 9,
    },
    {
      code: 'quickscan_monthly',
      name: 'QuickScan monthly',
      product: BillingProduct.QUICK_SCAN,
      amountInr: 399,
      durationDays: 30,
      sortOrder: 10,
    },
    {
      code: 'quickcrm_trial',
      name: 'CRM trial',
      product: BillingProduct.QUICK_CRM,
      amountInr: 65,
      durationDays: 7,
      sortOrder: 11,
    },
    {
      code: 'quickcrm_monthly',
      name: 'CRM monthly',
      product: BillingProduct.QUICK_CRM,
      amountInr: 299,
      durationDays: 30,
      sortOrder: 12,
    },
  ];

const DEFAULT_MARKETPLACE_CATEGORIES: Array<Pick<MarketplaceCategory, 'name' | 'sortOrder'>> = [
  { name: 'Standees', sortOrder: 1 },
  { name: 'Cards & NFC', sortOrder: 2 },
];

type ProductSeed = Pick<
  QrProduct,
  'name' | 'description' | 'dimensions' | 'imageUrl' | 'priceInr' | 'sortOrder'
> & { categoryName: string };

const DEFAULT_QR_PRODUCTS: ProductSeed[] = DEFAULT_QR_PRODUCT_SEEDS.map(
  ({ categoryName, name, description, dimensions, imageUrl, priceInr, sortOrder }) => ({
    categoryName,
    name,
    description,
    dimensions,
    imageUrl,
    priceInr,
    sortOrder,
  }),
);

@Injectable()
export class PlatformBootstrap implements OnModuleInit {
  private readonly logger = new Logger(PlatformBootstrap.name);

  constructor(
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(QrProduct) private readonly qrProducts: Repository<QrProduct>,
    @InjectRepository(MarketplaceCategory) private readonly categories: Repository<MarketplaceCategory>,
  ) {}

  async onModuleInit(): Promise<void> {
    const existing = await this.plans.find({ select: ['code'] });
    const codes = new Set(existing.map((row) => row.code));
    const missing = DEFAULT_PLANS.filter((seed) => !codes.has(seed.code));
    if (missing.length > 0) {
      await this.plans.save(missing.map((seed) => this.plans.create(seed)));
      this.logger.log(`Seeded ${missing.length} subscription plan(s)`);
    }

    // Only rename the original defaults; keep custom plan names and existing IDs.
    for (const period of ['trial', 'monthly']) {
      await this.plans.update(
        { code: `quickmenu_${period}`, name: In([`Quick Commerce ${period}`, `QuickCommerce ${period}`]) },
        { name: `QuickPick ${period}` },
      );
    }

    const categoryByName = await this.ensureMarketplaceCategories();

    const productCount = await this.qrProducts.count();
    if (productCount === 0) {
      await this.qrProducts.save(
        DEFAULT_QR_PRODUCTS.map((seed) => {
          const { categoryName, ...product } = seed;
          return this.qrProducts.create({
            ...product,
            categoryId: categoryByName.get(categoryName)?.id ?? null,
          });
        }),
      );
      this.logger.log(`Seeded ${DEFAULT_QR_PRODUCTS.length} marketplace QR products`);
    } else {
      await this.backfillProductCategories(categoryByName);
    }

    await this.backfillProductAssets();
    await this.backfillPaidTrialPlans();
  }

  /** One-time: legacy free trials (₹0) → paid intro trials from DEFAULT_PLANS seeds. */
  private async backfillPaidTrialPlans(): Promise<void> {
    for (const seed of DEFAULT_PLANS) {
      if (!isTrialPlanCode(seed.code) || seed.amountInr <= 0) continue;
      const updated = await this.plans.update(
        { code: seed.code, amountInr: 0 },
        { amountInr: seed.amountInr },
      );
      if (updated.affected && updated.affected > 0) {
        this.logger.log(`Updated ${seed.code} from free to ₹${seed.amountInr} intro trial`);
      }
    }
  }

  private async ensureMarketplaceCategories(): Promise<Map<string, MarketplaceCategory>> {
    const existing = await this.categories.find({ order: { sortOrder: 'ASC', name: 'ASC' } });
    if (existing.length === 0) {
      await this.categories.save(
        DEFAULT_MARKETPLACE_CATEGORIES.map((seed) => this.categories.create(seed)),
      );
      this.logger.log(`Seeded ${DEFAULT_MARKETPLACE_CATEGORIES.length} marketplace categor(ies)`);
      const rows = await this.categories.find();
      return new Map(rows.map((row) => [row.name, row]));
    }
    return new Map(existing.map((row) => [row.name, row]));
  }

  private async backfillProductCategories(categoryByName: Map<string, MarketplaceCategory>): Promise<void> {
    const uncategorized = await this.qrProducts.find({ where: { categoryId: IsNull() } });
    if (uncategorized.length === 0) return;
    const standees = categoryByName.get('Standees');
    const cards = categoryByName.get('Cards & NFC');
    for (const product of uncategorized) {
      const lower = product.name.toLowerCase();
      if (lower.includes('nfc') || lower.includes('card')) {
        product.categoryId = cards?.id ?? standees?.id ?? null;
      } else {
        product.categoryId = standees?.id ?? null;
      }
    }
    await this.qrProducts.save(uncategorized);
  }

  private async backfillProductAssets(): Promise<void> {
    const products = await this.qrProducts.find();
    const updates: QrProduct[] = [];
    for (const product of products) {
      const assets = defaultAssetsForProductName(product.name);
      if (!assets) continue;
      let changed = false;
      if (product.name === 'Menu table tent — QuickCommerce') {
        product.name = 'Menu table tent — QuickPick';
        changed = true;
      }
      const upgradedUrl = upgradeMarketplaceImageUrl(product.imageUrl);
      const targetUrl = upgradedUrl ?? assets.imageUrl;
      if (!product.imageUrl || product.imageUrl !== targetUrl) {
        product.imageUrl = targetUrl;
        changed = true;
      }
      if (
        product.dimensions !== assets.dimensions &&
        (product.dimensions == null ||
          product.dimensions === '4×6 in' ||
          product.dimensions === 'CR80')
      ) {
        product.dimensions = assets.dimensions;
        changed = true;
      }
      if (changed) updates.push(product);
    }
    if (updates.length > 0) {
      await this.qrProducts.save(updates);
      this.logger.log(`Backfilled marketplace assets for ${updates.length} product(s)`);
    }
  }
}
