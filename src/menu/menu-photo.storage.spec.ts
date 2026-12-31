import sharp from 'sharp';
import { encodeMenuWebp, MENU_STORED_MAX_BYTES } from './menu-photo.storage';

describe('encodeMenuWebp', () => {
  it('converts a large jpeg to webp under 1 MB', async () => {
    const jpeg = await sharp({
      create: {
        width: 2400,
        height: 1800,
        channels: 3,
        background: { r: 128, g: 128, b: 128 },
        noise: { type: 'gaussian', mean: 128, sigma: 40 },
      },
    })
      .jpeg({ quality: 100 })
      .toBuffer();
    expect(jpeg.length).toBeGreaterThan(MENU_STORED_MAX_BYTES);

    const out = await encodeMenuWebp(jpeg, 'image/jpeg', { width: 960, height: 960 });
    expect(out.length).toBeLessThan(MENU_STORED_MAX_BYTES);
    expect((await sharp(out).metadata()).format).toBe('webp');
  });
});
