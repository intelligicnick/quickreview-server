export const DESIGN_TEMPLATES = ['sale', 'festival', 'cta', 'hours', 'new', 'custom'] as const;
export type DesignTemplate = (typeof DESIGN_TEMPLATES)[number];

export const DESIGN_LOOKS = [
  'festival-gold',
  'hot-sale',
  'night-glam',
  'soft-spa',
  'clean',
  'royal',
] as const;
export type DesignLook = (typeof DESIGN_LOOKS)[number];

export const DESIGN_LOOK_HINTS: Record<DesignLook, string> = {
  'festival-gold':
    'Mood only: champagne gold highlights on espresso brown, soft candlelight, premium festive calm, no garish neon.',
  'hot-sale':
    'Mood only: deep burgundy velvet easing into warm ivory, refined sale urgency, boutique retail not discount flyer.',
  'night-glam':
    'Mood only: midnight indigo and soft periwinkle, silk-like depth, urban evening, subtle bokeh, no green neon.',
  'soft-spa':
    'Mood only: linen, dusty blush and warm stone, natural window light, calm spa boutique, matte textures.',
  clean:
    'Mood only: warm editorial paper, soft shadow, black ink accents, generous whitespace, magazine layout feel.',
  royal:
    'Mood only: obsidian black with thin antique gilt accent, evening invitation luxury, restrained not harsh yellow.',
};

export const DESIGN_PICTURE_MODES = ['photos', 'design'] as const;
export type DesignPictureMode = (typeof DESIGN_PICTURE_MODES)[number];

export const DESIGN_PICTURE_HINTS: Record<DesignPictureMode, string> = {
  photos:
    'Professional advertising photography for an Indian local business: believable interior or service scene, shallow depth of field, natural light. Leave clear negative space at top and bottom for typography. No celebrities, no brand logos, no readable text or numbers.',
  design:
    'Abstract graphic backdrop: color fields, subtle gradients, elegant shapes or texture only. No photographs of people. Leave clear negative space for typography overlay.',
};

export const DESIGN_DAILY_LIMIT = 5;
export const DESIGN_MONTHLY_LIMIT = 20;
export const DESIGN_ASPECT_RATIO = '9:16';

export const DESIGN_ASPECT_RATIOS = ['9:16', '1:1', '4:5'] as const;
export type DesignAspectRatio = (typeof DESIGN_ASPECT_RATIOS)[number];

export const DESIGN_ASPECT_RATIO_META: Record<DesignAspectRatio, { label: string; channel: string }> = {
  '9:16': { label: 'Story 9:16', channel: 'WhatsApp Status · Instagram Stories' },
  '1:1': { label: 'Square 1:1', channel: 'Instagram · Facebook post' },
  '4:5': { label: 'Portrait 4:5', channel: 'Instagram feed' },
};