/**
 * Dev: seed QuickRevisit visits + reward unlocks.
 * Usage: node scripts/seed-dev-revisit.mjs [10-digit-mobile] [visitCount] [locationId]
 */
import mysql from 'mysql2/promise';
import { randomUUID } from 'node:crypto';
import { config } from 'dotenv';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: join(__dirname, '../.env') });

const rawMobile = process.argv[2] || '9029965109';
const TARGET_VISITS = Math.max(1, parseInt(process.argv[3] || '10', 10));
const LOCATION_ID = process.argv[4] || '9283790c-ac19-4c9e-b528-bc91ab2e4242';

function normalizeIndianMobile(raw) {
  let digits = raw.trim().replace(/\D/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  if (digits.length !== 12 || !digits.startsWith('91')) {
    throw new Error(`Invalid mobile: ${raw}`);
  }
  return `+${digits}`;
}

function rewardCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = 'QR-';
  for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

async function main() {
  const mobileE164 = normalizeIndianMobile(rawMobile);
  const conn = await mysql.createConnection(process.env.DATABASE_URL);

  try {
    const [locs] = await conn.query(
      'SELECT id, businessId, name FROM locations WHERE id = ? LIMIT 1',
      [LOCATION_ID],
    );
    if (!locs.length) throw new Error('Location not found');
    const { id: locationId, businessId, name: locationName } = locs[0];

    let [customers] = await conn.query(
      'SELECT id, name, totalVisits FROM revisit_customers WHERE businessId = ? AND mobileE164 = ? LIMIT 1',
      [businessId, mobileE164],
    );
    let customerId;
    if (!customers.length) {
      customerId = randomUUID();
      await conn.query(
        `INSERT INTO revisit_customers (id, businessId, mobileE164, name, firstVisitAt, lastVisitAt, totalVisits, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, NULL, NULL, 0, NOW(), NOW())`,
        [customerId, businessId, mobileE164, 'Demo Guest'],
      );
      console.log('Created revisit customer', mobileE164);
    } else {
      customerId = customers[0].id;
    }

    const [existing] = await conn.query(
      'SELECT id, visitNumber, visitedAt FROM revisit_visits WHERE customerId = ? AND locationId = ? ORDER BY visitNumber ASC',
      [customerId, locationId],
    );

    const have = new Set(existing.map((v) => v.visitNumber));
    const now = Date.now();
    let added = 0;

    for (let n = 1; n <= TARGET_VISITS; n++) {
      if (have.has(n)) continue;
      const visitedAt = new Date(now - (TARGET_VISITS - n) * 24 * 3_600_000);
      const idem = `seed-${n}-${customerId.slice(0, 8)}`;
      await conn.query(
        `INSERT INTO revisit_visits
         (id, customerId, businessId, locationId, qrId, mobileE164, visitedAt, visitNumber, source, sessionId, idempotencyKey, createdAt)
         VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 'quick_revisit', NULL, ?, ?)`,
        [
          randomUUID(),
          customerId,
          businessId,
          locationId,
          mobileE164,
          visitedAt,
          n,
          idem,
          visitedAt,
        ],
      );
      added++;
    }

    const [allVisits] = await conn.query(
      'SELECT visitedAt FROM revisit_visits WHERE customerId = ? AND businessId = ? ORDER BY visitedAt ASC',
      [customerId, businessId],
    );
    const first = allVisits[0]?.visitedAt ?? new Date();
    const last = allVisits[allVisits.length - 1]?.visitedAt ?? new Date();
    const totalBusiness = allVisits.length;

    await conn.query(
      `UPDATE revisit_customers SET firstVisitAt = ?, lastVisitAt = ?, totalVisits = ?, updatedAt = NOW() WHERE id = ?`,
      [first, last, totalBusiness, customerId],
    );

    const [rewards] = await conn.query(
      'SELECT id, visitThreshold, name FROM revisit_rewards WHERE businessId = ? AND active = 1',
      [businessId],
    );

    for (const reward of rewards) {
      if (reward.visitThreshold > TARGET_VISITS) continue;
      const [cr] = await conn.query(
        'SELECT id FROM revisit_customer_rewards WHERE customerId = ? AND rewardId = ? LIMIT 1',
        [customerId, reward.id],
      );
      if (cr.length) continue;
      const unlockAt = new Date(now - (TARGET_VISITS - reward.visitThreshold) * 24 * 3_600_000);
      await conn.query(
        `INSERT INTO revisit_customer_rewards
         (id, customerId, rewardId, unlockedAt, redeemedAt, status, rewardCode, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, NULL, 'unlocked', ?, ?, ?)`,
        [randomUUID(), customerId, reward.id, unlockAt, rewardCode(), unlockAt, unlockAt],
      );
    }

    const [scopeCount] = await conn.query(
      'SELECT COUNT(*) AS n FROM revisit_visits WHERE customerId = ? AND locationId = ?',
      [customerId, locationId],
    );

    console.log(
      `Revisit seeded: ${locationName} · ${mobileE164} · ${scopeCount[0].n} visits at location (+${added} new rows)`,
    );
  } finally {
    await conn.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});