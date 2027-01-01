import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const MAX_EDGE = 960;
const ALLOWED_FORMAT = new Set(['jpeg', 'png', 'webp']);

export const MENU_PHOTO_SLOTS = 2;
export const CATALOG_BANNER_MARKER = 'local:banner';
/** Incoming phone/camera originals. Stored files are WebP under 1 MB. */
export const MENU_UPLOAD_MAX_BYTES = 25 * 1024 * 1024;
export const MENU_STORED_MAX_BYTES = 1024 * 1024;
const BANNER_MAX_WIDTH = 1280;
const BANNER_MAX_HEIGHT = 480;
const HIGH_QUALITY = 90;

export function menuPhotoRoot(): string {
  return process.env.MENU_UPLOAD_DIR ?? join(process.cwd(), 'data', 'menu-photos');
}

export function menuPhotoPath(itemId: string, slot: number): string {
  return join(menuPhotoRoot(), itemId, `${slot}.webp`);
}

export function isLocalPhotoRef(value: string): boolean {
  return value === 'local:0' || value === 'local:1';
}

export function isCatalogBannerRef(value: string): boolean {
  return value === CATALOG_BANNER_MARKER;
}

export function catalogBannerPath(locationId: string): string {
  return join(menuPhotoRoot(), locationId, 'banner.webp');
}

export function localPhotoSlot(value: string): number {
  return value === 'local:1' ? 1 : 0;
}

export async function encodeMenuWebp(
  buffer: Buffer,
  mimeType: string,
  size: { width: number; height: number },
): Promise<Buffer> {
  const format = (await sharp(buffer).metadata()).format;
  if (!format || !ALLOWED_FORMAT.has(format)) {
    throw new Error('Unsupported image type');
  }
  let quality = HIGH_QUALITY;
  let scale = 1;
  for (let i = 0; i < 10; i++) {
    const out = await sharp(buffer)
      .rotate()
      .resize({
        width: Math.max(1, Math.round(size.width * scale)),
        height: Math.max(1, Math.round(size.height * scale)),
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality })
      .toBuffer();
    if (out.length < MENU_STORED_MAX_BYTES) return out;
    if (quality > 72) quality -= 6;
    else scale *= 0.85;
  }
  throw new Error('Could not compress image under 1 MB');
}

export async function saveMenuPhoto(itemId: string, slot: number, buffer: Buffer, mimeType: string): Promise<void> {
  if (slot < 0 || slot >= MENU_PHOTO_SLOTS) {
    throw new Error('Invalid photo slot');
  }
  const dir = join(menuPhotoRoot(), itemId);
  await mkdir(dir, { recursive: true });
  const out = await encodeMenuWebp(buffer, mimeType, { width: MAX_EDGE, height: MAX_EDGE });
  await writeFile(menuPhotoPath(itemId, slot), out);
}

export async function readMenuPhoto(itemId: string, slot: number): Promise<Buffer | null> {
  try {
    return await readFile(menuPhotoPath(itemId, slot));
  } catch {
    return null;
  }
}

export async function saveCatalogBanner(locationId: string, buffer: Buffer, mimeType: string): Promise<void> {
  const dir = join(menuPhotoRoot(), locationId);
  await mkdir(dir, { recursive: true });
  const out = await encodeMenuWebp(buffer, mimeType, { width: BANNER_MAX_WIDTH, height: BANNER_MAX_HEIGHT });
  await writeFile(catalogBannerPath(locationId), out);
}

export async function readCatalogBanner(locationId: string): Promise<Buffer | null> {
  try {
    return await readFile(catalogBannerPath(locationId));
  } catch {
    return null;
  }
}

export async function deleteCatalogBanner(locationId: string): Promise<void> {
  try {
    await unlink(catalogBannerPath(locationId));
  } catch {
    // missing file is fine
  }
}

export function resolveCatalogBannerUrl(
  appUrl: string,
  locationId: string,
  stored: string | null | undefined,
): string | null {
  const row = stored?.trim();
  if (!row) return null;
  if (isCatalogBannerRef(row)) {
    const base = appUrl.replace(/\/$/, '');
    return `${base}/api/public/menu/locations/${locationId}/banner`;
  }
  return row;
}

export async function deleteMenuPhoto(itemId: string, slot: number): Promise<void> {
  try {
    await unlink(menuPhotoPath(itemId, slot));
  } catch {
    // missing file is fine
  }
}

export function normalizeStoredImageUrls(imageUrls: string[] | null | undefined, legacyUrl: string | null): string[] {
  const rows = [...(imageUrls ?? [])].filter((row) => typeof row === 'string' && row.trim()).slice(0, MENU_PHOTO_SLOTS);
  if (rows.length) return rows;
  if (legacyUrl?.trim()) return [legacyUrl.trim()];
  return [];
}

export function resolveMenuImageUrls(
  appUrl: string,
  itemId: string,
  imageUrls: string[] | null | undefined,
  legacyUrl: string | null,
): string[] {
  const stored = normalizeStoredImageUrls(imageUrls, legacyUrl);
  const base = appUrl.replace(/\/$/, '');
  const ordered: string[] = [];
  const push = (ref: string | undefined) => {
    if (!ref || ordered.length >= MENU_PHOTO_SLOTS) return;
    if (ordered.some((row) => row === ref)) return;
    ordered.push(ref);
  };
  push(stored.find((row) => row === 'local:0'));
  push(stored.find((row) => row === 'local:1'));
  for (const row of stored) {
    if (!isLocalPhotoRef(row)) push(row);
  }
  return ordered.map((row) => {
    if (isLocalPhotoRef(row)) {
      const slot = localPhotoSlot(row);
      return `${base}/api/public/menu/items/${itemId}/photos/${slot}`;
    }
    return row;
  });
}
