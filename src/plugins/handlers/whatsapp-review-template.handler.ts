import type { PluginHandler } from '../plugin-handler.interface';
import { validatePluginConfig } from '../config-validate';

const HANDLER_ID = 'whatsapp-review-template';

const defaultSchema = {
  fields: [
    {
      key: 'messageTemplate',
      label: 'WhatsApp message template',
      type: 'textarea' as const,
      default:
        'Hi! We would love your feedback. Please leave us a quick review here: {{link}}',
      maxLength: 500,
      placeholder: 'Use {{link}} and {{locationName}}',
    },
  ],
};

function buildShareUrl(template: string, link: string, locationName: string): string {
  const message = template
    .replace(/\{\{link\}\}/g, link)
    .replace(/\{\{locationName\}\}/g, locationName);
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export const whatsappReviewTemplateHandler: PluginHandler = {
  id: HANDLER_ID,
  name: 'WhatsApp review template',
  description: 'Custom WhatsApp message when sharing the review link',
  defaultConfigSchema: defaultSchema,
  supportedSurfaces: ['quickreview.qr'],
  validateConfig(config, schema) {
    return validatePluginConfig(config, schema ?? defaultSchema);
  },
  getContrib(config, surface, ctx) {
    if (surface !== 'quickreview.qr') return null;
    const template =
      typeof config.messageTemplate === 'string' && config.messageTemplate.trim()
        ? config.messageTemplate.trim()
        : String(defaultSchema.fields[0].default);
    const link = typeof ctx.link === 'string' ? ctx.link : '';
    if (!link) return null;
    const locationName = ctx.locationName ?? 'our shop';
    return {
      kind: 'whatsapp-share',
      label: 'Share with custom message',
      href: buildShareUrl(template, link, locationName),
    };
  },
};