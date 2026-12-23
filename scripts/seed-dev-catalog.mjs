/**
 * Dev-only: enrich QuickMenu / guest catalogue for manual UI testing.
 * Usage: node scripts/seed-dev-catalog.mjs [locationId]
 */
import mysql from 'mysql2/promise';
import { randomUUID } from 'node:crypto';
import { config } from 'dotenv';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: join(__dirname, '../.env') });

const LOCATION_ID = process.argv[2] || '9283790c-ac19-4c9e-b528-bc91ab2e4242';

/** Stable dev images (picsum — unsplash IDs in old seeds often 404). */
const IMG = {
  tikka: 'https://picsum.photos/id/292/480/480',
  curry: 'https://picsum.photos/id/312/480/480',
  bread: 'https://picsum.photos/id/225/480/480',
  naan: 'https://picsum.photos/id/488/480/480',
  ice: 'https://picsum.photos/id/1080/480/480',
  chai: 'https://picsum.photos/id/766/480/480',
  banner: 'https://picsum.photos/id/1080/1200/400',
};

const UPDATES = [
  {
    name: 'Chicken tikka',
    description: `Tandoori classic — yogurt-marinated, char-grilled.

- Smoky finish
- Mint chutney on the side
- Great as a starter`,
    imageUrls: [IMG.tikka],
    isFeatured: 1,
    isAvailable: 1,
  },
  {
    name: 'Chicken lababdar',
    description: `Rich tomato-onion gravy with cream and kasuri methi.

Served with butter naan or jeera rice.`,
    imageUrls: [IMG.curry],
    isFeatured: 0,
    isAvailable: 0,
  },
  {
    name: 'Kali Dal',
    description: `Slow-cooked black lentils overnight.

- Creamy texture
- Finished with butter`,
    imageUrls: [IMG.curry],
    isFeatured: 1,
    isAvailable: 1,
  },
  {
    name: 'Lachcha Paratha',
    description: 'Flaky, layered whole-wheat bread.',
    imageUrls: [IMG.bread],
    isFeatured: 0,
    isAvailable: 1,
  },
  {
    name: 'Naan',
    description: `Soft leavened bread baked in the tandoor.

- Plain or garlic on request`,
    imageUrls: [IMG.naan],
    isFeatured: 1,
    isAvailable: 1,
  },
  {
    name: 'Vanilla Icecreame',
    description: 'Classic vanilla scoop — kid friendly.',
    imageUrls: [IMG.ice],
    isFeatured: 0,
    isAvailable: 1,
  },
];

/** categoryName → new items */
const NEW_BY_CATEGORY = {
  Chai: [
    {
      name: 'Masala Chai',
      description: `Kadak cutting chai.

- Cardamom & ginger
- Served hot`,
      priceInr: 40,
      isNonVeg: 0,
      isFeatured: 1,
      imageUrls: [IMG.chai],
    },
    {
      name: 'Filter Coffee',
      description: 'South Indian decoction with frothy milk.',
      priceInr: 50,
      isNonVeg: 0,
      isFeatured: 0,
      imageUrls: [IMG.chai],
    },
  ],
  'Main Course': [
    {
      name: 'Paneer Butter Masala',
      description: `Cottage cheese in tomato-butter gravy.

- Mildly sweet
- Pairs with naan`,
      priceInr: 320,
      isNonVeg: 0,
      isFeatured: 1,
      imageUrls: [IMG.curry],
    },
  ],
  HI: [
    {
      name: 'Chef Special Thali',
      description: `Today's combo platter.

- 2 curries
- Dal, rice, roti
- Dessert bite`,
      priceInr: 449,
      isNonVeg: 0,
      isFeatured: 1,
      imageUrls: [IMG.tikka, IMG.curry],
    },
  ],
  Bye: [
    {
      name: 'Gulab Jamun (2 pcs)',
      description: 'Warm milk-solid dumplings in rose-cardamom syrup.',
      priceInr: 90,
      isNonVeg: 0,
      isFeatured: 0,
      imageUrls: [IMG.ice],
    },
  ],
  STARTER: [
    {
      name: 'Crispy Corn',
      description: 'Spiced corn fritters with chaat masala.',
      priceInr: 180,
      isNonVeg: 0,
      isFeatured: 0,
      imageUrls: [IMG.tikka],
    },
  ],
};

function allItemImagePatches() {
  const map = new Map();
  for (const row of UPDATES) map.set(row.name, row.imageUrls);
  for (const items of Object.values(NEW_BY_CATEGORY)) {
    for (const item of items) map.set(item.name, item.imageUrls);
  }
  return map;
}

async function main() {
  const conn = await mysql.createConnection(process.env.DATABASE_URL);
  try {
    const [locRows] = await conn.query(
      'SELECT id, name, slug FROM locations WHERE id = ? LIMIT 1',
      [LOCATION_ID],
    );
    if (!locRows.length) {
      console.error('Location not found:', LOCATION_ID);
      process.exit(1);
    }
  const loc = locRows[0];
    console.log('Seeding catalogue for', loc.name, `(/menu/${loc.slug})`);

    await conn.query(
      `UPDATE locations SET address = ?, phone = ?, catalogBannerUrl = ?, menuCartEnabled = 1 WHERE id = ?`,
      [
        '12 MG Road, Indiranagar, Bengaluru 560038',
        '+91 98765 43210',
        IMG.banner,
        LOCATION_ID,
      ],
    );

    for (const row of UPDATES) {
      await conn.query(
        `UPDATE menu_items SET description = ?, imageUrls = ?, imageUrl = NULL,
         isFeatured = ?, isAvailable = ? WHERE locationId = ? AND name = ?`,
        [
          row.description,
          JSON.stringify(row.imageUrls),
          row.isFeatured,
          row.isAvailable,
          LOCATION_ID,
          row.name,
        ],
      );
    }

    const [cats] = await conn.query(
      'SELECT id, name FROM menu_categories WHERE locationId = ?',
      [LOCATION_ID],
    );
    const catByName = Object.fromEntries(cats.map((c) => [c.name, c.id]));

    const [variants] = await conn.query(
      `SELECT id, categoryId, name FROM menu_category_price_variants
       WHERE categoryId IN (?)`,
      [cats.map((c) => c.id)],
    );
    const variantsByCat = new Map();
    for (const v of variants) {
      if (!variantsByCat.has(v.categoryId)) variantsByCat.set(v.categoryId, []);
      variantsByCat.get(v.categoryId).push(v);
    }

    let created = 0;
    for (const [catName, items] of Object.entries(NEW_BY_CATEGORY)) {
      const categoryId = catByName[catName];
      if (!categoryId) {
        console.warn('Skip unknown category', catName);
        continue;
      }
      const catVariants = variantsByCat.get(categoryId) || [];
      const [maxSort] = await conn.query(
        'SELECT COALESCE(MAX(sortOrder), -1) AS m FROM menu_items WHERE categoryId = ?',
        [categoryId],
      );
      let sortOrder = maxSort[0].m + 1;

      for (const item of items) {
        const [existing] = await conn.query(
          'SELECT id FROM menu_items WHERE categoryId = ? AND name = ? LIMIT 1',
          [categoryId, item.name],
        );
        if (existing.length) continue;

        const itemId = randomUUID();
        await conn.query(
          `INSERT INTO menu_items
           (id, locationId, categoryId, name, description, priceInr, isNonVeg, isAvailable, isFeatured, imageUrl, imageUrls, sortOrder, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, NULL, ?, ?, NOW(), NOW())`,
          [
            itemId,
            LOCATION_ID,
            categoryId,
            item.name,
            item.description,
            item.priceInr,
            item.isNonVeg,
            item.isFeatured ? 1 : 0,
            JSON.stringify(item.imageUrls),
            sortOrder++,
          ],
        );

        for (const v of catVariants) {
          let price = item.priceInr;
          if (v.name === 'Half' && catVariants.length > 1) price = Math.round(item.priceInr * 0.65);
          if (v.name === 'Qty' && item.priceInr < 100) price = item.priceInr;
          await conn.query(
            `INSERT INTO menu_item_variant_prices (id, itemId, variantId, priceInr, createdAt, updatedAt)
             VALUES (?, ?, ?, ?, NOW(), NOW())`,
            [randomUUID(), itemId, v.id, price],
          );
        }
        created++;
      }
    }

    for (const [name, imageUrls] of allItemImagePatches()) {
      await conn.query(
        `UPDATE menu_items SET imageUrls = ?, imageUrl = NULL WHERE locationId = ? AND name = ?`,
        [JSON.stringify(imageUrls), LOCATION_ID, name],
      );
    }

    const [counts] = await conn.query(
      `SELECT
         (SELECT COUNT(*) FROM menu_items WHERE locationId = ?) AS items,
         (SELECT COUNT(*) FROM menu_items WHERE locationId = ? AND description IS NOT NULL AND TRIM(description) <> '') AS withDesc,
         (SELECT COUNT(*) FROM menu_items WHERE locationId = ? AND isAvailable = 0) AS hidden`,
      [LOCATION_ID, LOCATION_ID, LOCATION_ID],
    );
    console.log('Done.', counts[0], `+${created} new items`);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});