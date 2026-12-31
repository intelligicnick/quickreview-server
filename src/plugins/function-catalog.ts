export type CatalogEntry = { id: string; label: string; description?: string };

export const PLUGIN_TRIGGERS: CatalogEntry[] = [
  {
    id: 'review.link.available',
    label: 'Review link available',
    description: 'Merchant views or copies the public review link',
  },
  {
    id: 'qr.render',
    label: 'QR code rendered',
    description: 'Merchant previews a QR code in the dashboard',
  },
];

export const PLUGIN_ACTIONS: CatalogEntry[] = [
  {
    id: 'ui.whatsapp.share',
    label: 'WhatsApp share button',
    description: 'Show a WhatsApp share action with a custom message',
  },
  {
    id: 'ui.qr.appearance',
    label: 'QR appearance options',
    description: 'Apply colours and optional centre logo on merchant QR previews',
  },
];

export const PLUGIN_PLACEMENTS: CatalogEntry[] = [
  { id: 'quickreview.qr', label: 'QuickReview — QR & link tab' },
  { id: 'qr.preview', label: 'QR codes & standees previews' },
  { id: 'quickcommerce.menu.guest', label: 'QuickPick — guest menu' },
  { id: 'quickcommerce.admin', label: 'QuickPick — merchant admin' },
];

export const PLUGIN_SURFACES = [
  'quickreview.qr',
  'qr.preview',
  'quickcommerce.menu.guest',
  'quickcommerce.admin',
] as const;
export type PluginSurface = (typeof PLUGIN_SURFACES)[number];

export function catalogIds(entries: CatalogEntry[]): Set<string> {
  return new Set(entries.map((e) => e.id));
}

export function validateFunctionDefinition(def: {
  triggerId: string;
  actionId: string;
  placementId: string;
}): boolean {
  return (
    catalogIds(PLUGIN_TRIGGERS).has(def.triggerId) &&
    catalogIds(PLUGIN_ACTIONS).has(def.actionId) &&
    catalogIds(PLUGIN_PLACEMENTS).has(def.placementId)
  );
}

export function getFunctionCatalog() {
  return {
    triggers: PLUGIN_TRIGGERS,
    actions: PLUGIN_ACTIONS,
    placements: PLUGIN_PLACEMENTS,
    surfaces: PLUGIN_SURFACES,
  };
}