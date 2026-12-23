import type { PluginHandler } from '../plugin-handler.interface';
import { validatePluginConfig } from '../config-validate';

const HANDLER_ID = 'qr-appearance';

const defaultSchema = {
  fields: [
    {
      key: 'fgColor',
      label: 'QR foreground',
      type: 'color' as const,
      default: '#101828',
      scope: 'location' as const,
    },
    {
      key: 'bgColor',
      label: 'QR background',
      type: 'color' as const,
      default: '#ffffff',
      scope: 'location' as const,
    },
    {
      key: 'showCenterLogo',
      label: 'Show centre logo',
      type: 'boolean' as const,
      default: true,
      scope: 'location' as const,
    },
    {
      key: 'logoUrl',
      label: 'Centre logo URL (optional https)',
      type: 'string' as const,
      default: '',
      maxLength: 1000,
      scope: 'location' as const,
    },
  ],
};

function safeLogoUrl(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const t = val.trim();
  if (!t) return null;
  if (t.startsWith('https://') && t.length <= 1000) return t;
  return null;
}

export const qrAppearanceHandler: PluginHandler = {
  id: HANDLER_ID,
  name: 'QR appearance',
  description: 'Colours and optional centre logo on merchant QR previews',
  defaultConfigSchema: defaultSchema,
  supportedSurfaces: ['qr.preview', 'quickreview.qr'],
  validateConfig(config, schema) {
    return validatePluginConfig(config, schema ?? defaultSchema);
  },
  getContrib(config, surface) {
    if (surface !== 'qr.preview' && surface !== 'quickreview.qr') return null;
    const fg =
      typeof config.fgColor === 'string' && config.fgColor
        ? config.fgColor
        : '#101828';
    const bg =
      typeof config.bgColor === 'string' && config.bgColor ? config.bgColor : '#ffffff';
    const showCenterLogo = config.showCenterLogo !== false;
    const logoUrl = showCenterLogo
      ? safeLogoUrl(config.logoUrl) ?? '/logo-q.png'
      : null;
    return {
      kind: 'qr-appearance',
      fgColor: fg,
      bgColor: bg,
      showCenterLogo,
      logoUrl,
    };
  },
};