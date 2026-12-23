import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PluginPublicationStatus } from './enums/plugin-publication-status.enum';
import { PluginRegistry } from './entities/plugin-registry.entity';
import { qrAppearanceHandler } from './handlers/qr-appearance.handler';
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
      if (exists) continue;
      await this.registry.save(
        this.registry.create({
          ...seed,
          publicationStatus: PluginPublicationStatus.DRAFT,
          globallyDisabled: false,
          sortOrder: 0,
        }),
      );
      this.log.log(`Seeded plugin registry row: ${seed.slug}`);
    }
  }
}