import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PluginPublicationStatus } from './enums/plugin-publication-status.enum';
import { PluginRegistry } from './entities/plugin-registry.entity';
import { RESTAURANT_SUITE_SLUG } from '../restaurant-suite/restaurant-module-ids';
import { RESTAURANT_SUITE_USAGE_GUIDE } from '../restaurant-suite/restaurant-suite-usage';
import { qrAppearanceHandler } from './handlers/qr-appearance.handler';
import { quickcommerceRestaurantSuiteHandler } from './handlers/quickcommerce-restaurant-suite.handler';
import { whatsappReviewTemplateHandler } from './handlers/whatsapp-review-template.handler';

const DEMO_PLUGINS = [
  {
    slug: 'whatsapp-review-template',
    handlerId: whatsappReviewTemplateHandler.id,
    name: 'WhatsApp review message',
    shortDescription: 'Share your review link on WhatsApp with a custom message template.',
    longDescription:
      'Adds an extra WhatsApp share button on QuickReview using your message. Use {{link}} and {{locationName}} in the template. Does not remove the built-in share action.',
    listing: {
      category: 'Reviews',
      iconUrl: null,
      screenshotUrls: [] as string[],
      developer: 'QuickReview',
      version: '1.0.0',
      requiredPermissions: ['review.link.read'],
      configSchema: whatsappReviewTemplateHandler.defaultConfigSchema,
      functionDefinition: {
        triggerId: 'review.link.available',
        actionId: 'ui.whatsapp.share',
        placementId: 'quickreview.qr',
      },
      pricing: { kind: 'free' as const },
    },
  },
  {
    slug: 'qr-appearance',
    handlerId: qrAppearanceHandler.id,
    name: 'QR appearance',
    shortDescription: 'Custom colours and centre logo on your merchant QR previews.',
    longDescription:
      'Configure foreground and background colours per location. Optional centre logo URL (https). Applies to QuickReview and QR standee previews only.',
    listing: {
      category: 'Branding',
      iconUrl: null,
      screenshotUrls: [] as string[],
      developer: 'QuickReview',
      version: '1.0.0',
      requiredPermissions: ['qr.preview'],
      configSchema: qrAppearanceHandler.defaultConfigSchema,
      functionDefinition: {
        triggerId: 'qr.render',
        actionId: 'ui.qr.appearance',
        placementId: 'qr.preview',
      },
      pricing: { kind: 'free' as const },
    },
  },
  {
    slug: RESTAURANT_SUITE_SLUG,
    handlerId: quickcommerceRestaurantSuiteHandler.id,
    name: 'QuickPick Restaurant Suite',
    shortDescription:
      'Table QR ordering, live floor, waiters, kitchen tickets, and session billing for restaurants.',
    longDescription: RESTAURANT_SUITE_USAGE_GUIDE,
    listing: {
      category: 'QuickPick',
      iconUrl: null,
      screenshotUrls: [] as string[],
      developer: 'QuickReview',
      version: '1.0.0',
      requiredPermissions: ['quickcommerce.admin'],
      configSchema: quickcommerceRestaurantSuiteHandler.defaultConfigSchema,
      pricing: { kind: 'free' as const },
      eligibleBusinessCategories: ['restaurant', 'bakery'],
      moduleCatalog: [
        { id: 'table_qr', name: 'Table & QR Management' },
        { id: 'waiter_staff', name: 'Waiter & Staff' },
        { id: 'kitchen_kot', name: 'Kitchen & KOT' },
        { id: 'table_billing', name: 'Table Billing' },
        { id: 'reservations', name: 'Reservations & Waitlist' },
        { id: 'kitchen_kds', name: 'Kitchen Display' },
        { id: 'analytics', name: 'Restaurant Analytics' },
        { id: 'smart_upsell', name: 'Smart Upselling' },
        { id: 'quickreview', name: 'QuickReview Integration' },
      ],
    },
  },
];

@Injectable()
export class PluginsBootstrap implements OnModuleInit {
  private readonly log = new Logger(PluginsBootstrap.name);

  constructor(
    @InjectRepository(PluginRegistry) private readonly registry: Repository<PluginRegistry>,
  ) {}

  async onModuleInit(): Promise<void> {
    for (const seed of DEMO_PLUGINS) {
      const exists = await this.registry.exist({ where: { slug: seed.slug } });
      const devAutoPublish =
        process.env.NODE_ENV !== 'production' && seed.slug === RESTAURANT_SUITE_SLUG;
      if (!exists) {
        await this.registry.save(
          this.registry.create({
            ...seed,
            publicationStatus: devAutoPublish
              ? PluginPublicationStatus.PUBLISHED
              : PluginPublicationStatus.DRAFT,
            globallyDisabled: false,
            sortOrder: 0,
          }),
        );
        this.log.log(`Seeded plugin registry row: ${seed.slug}`);
        continue;
      }
      if (seed.slug === RESTAURANT_SUITE_SLUG) {
        const row = await this.registry.findOne({ where: { slug: seed.slug } });
        if (row) {
          if (row.name === 'QuickCommerce Restaurant Suite') row.name = seed.name;
          row.shortDescription = seed.shortDescription;
          row.longDescription = seed.longDescription;
          row.listing = { ...row.listing, ...seed.listing };
          row.handlerId = seed.handlerId;
          if (devAutoPublish && row.publicationStatus === PluginPublicationStatus.DRAFT) {
            row.publicationStatus = PluginPublicationStatus.PUBLISHED;
            this.log.log('Auto-published restaurant suite plugin (development)');
          }
          await this.registry.save(row);
          this.log.log(`Updated restaurant suite plugin listing copy`);
        }
      }
    }
  }
}