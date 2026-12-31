import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { BusinessMember } from '../src/members/business-member.entity';
import { MemberRole } from '../src/members/member-role.enum';
import { MenuItem } from '../src/menu/menu-item.entity';
import { MenuOrder, MenuOrderStatus } from '../src/menu/menu-order.entity';
import { User } from '../src/users/user.entity';
import { createTestApp } from './create-test-app';
import { MemoryMailService } from './memory-mail.service';

describe('QuickPick merchant workspace', () => {
  let app: INestApplication;
  let mail: MemoryMailService;
  let db: DataSource;
  let owner: { Authorization: string };
  let staff: typeof owner;
  let businessId: string;
  let locationId: string;
  let base: string;
  const http = () => request(app.getHttpServer());

  async function register(email: string) {
    const reg = await http().post('/api/auth/register')
      .send({ name: 'Merchant', email, password: 'Password1', mobile: '9876543210' }).expect(201);
    await http().post('/api/auth/verify-email').send({ token: mail.extractToken() }).expect(200);
    return { Authorization: `Bearer ${reg.body.data.accessToken}` };
  }

  async function newLocation(auth: typeof owner, business: string) {
    const res = await http().post(`/api/businesses/${business}/locations`).set(auth)
      .send({ name: `Cafe ${randomUUID().slice(0, 8)}`, menuMode: 'FOOD' }).expect(201);
    return res.body.data.id as string;
  }

  async function category(name: string, sortOrder = 1) {
    const res = await http().post(`${base}/categories`).set(owner).send({ name, sortOrder }).expect(201);
    return res.body.data as { id: string; priceVariants: { id: string }[] };
  }

  async function get(path: string) {
    return (await http().get(base + path).set(owner).expect(200)).body.data;
  }

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
    db = app.get(DataSource);
    expect(db.options).toMatchObject({ type: 'better-sqlite3', database: ':memory:' });
    owner = await register('owner@example.com');
    staff = await register('staff@example.com');
    const business = await http().post('/api/businesses').set(owner).send({ name: 'Cafe' }).expect(201);
    businessId = business.body.data.id;
    const user = await db.manager.findOneByOrFail(User, { email: 'staff@example.com' });
    await db.manager.save(db.manager.create(BusinessMember, {
      businessId, userId: user.id, role: MemberRole.STAFF,
    }));
  }, 30000);

  beforeEach(async () => {
    locationId = await newLocation(owner, businessId);
    base = `/api/locations/${locationId}/quickmenu`;
  });

  afterAll(async () => { await app?.close(); });

  it('summarizes the hub, resolves real combos, and filters paged category prices', async () => {
    const empty = await category('Empty', 8);
    const mains = await category('Mains');
    const variantPrices = mains.priceVariants.map((v, i) => ({ variantId: v.id, priceInr: 80 + 50 * i }));
    const items: string[] = [];
    for (const name of ['Soup', 'Noodles', 'Roll']) {
      const res = await http().post(`${base}/categories/${mains.id}/items`).set(owner).send({
        name, variantPrices, isFeatured: name !== 'Roll', isAvailable: name !== 'Roll',
        isNonVeg: name === 'Noodles', isCombo: true, description: '50% special',
      }).expect(201);
      items.push(res.body.data.id);
    }
    const combo = await http().post(`${base}/combos`).set(owner).send({
      name: 'Lunch', discountType: 'inr', discountValue: 10,
      lines: items.slice(0, 2).map((itemId) => ({ itemId, variantId: variantPrices[0].variantId })),
    }).expect(201);
    for (const status of [MenuOrderStatus.NEW, MenuOrderStatus.ACCEPTED]) {
      await db.manager.save(db.manager.create(MenuOrder, { locationId, status, totalInr: 100, lines: [] }));
    }
    const workspace = await get('/workspace');
    expect(workspace).toMatchObject({
      canManage: true, menuUnlocked: false, priceVariantScope: 'category', complete: true,
      counts: { total: 3, featured: 2, unavailable: 1, combos: 1, newOrders: 1 },
      categories: [
        { id: mains.id, sortOrder: 1, priceVariants: mains.priceVariants, itemCount: 3, items: items.map((id) => ({ id })) },
        { id: empty.id, sortOrder: 8, itemCount: 0, items: [] },
      ],
      combos: [{ id: combo.body.data.id, comboPriceInr: 150 }],
    });
    const page = await get(`/items?page=2&limit=1&categoryId=${mains.id}&featured=true&availability=available`);
    expect(page).toMatchObject({
      total: 2,
      items: [{ id: items[1], categoryId: mains.id, sortOrder: 2, displayPriceInr: 80, maxPriceInr: 130 }],
    });
    expect(page.items[0].variantPrices).toEqual(expect.arrayContaining(variantPrices));
    expect((await get('/items?q=OOd&type=nonveg')).items[0]).toEqual(page.items[0]);
    expect(await get('/items?type=veg&availability=unavailable')).toMatchObject({ total: 1, items: [{ id: items[2] }] });
    expect((await get('/items?q=50%25')).total).toBe(3);
    await http().patch(`${base}/items/${items[0]}`).set(owner).send({ description: null }).expect(200);
    expect((await get('/items?q=50%25')).total).toBe(2);
    expect((await get('/items?q=_')).total).toBe(0);
    expect(await get('/items?page=5&limit=1')).toEqual({ items: [], total: 3 });
    for (const query of ['limit=101', 'page=0', 'featured=1', 'type=invalid']) {
      await http().get(`${base}/items?${query}`).set(owner).expect(400);
    }

    await http().delete(`${base}/categories/${mains.id}`).set(owner).expect(409);
    await http().delete(`${base}/categories/${empty.id}`).set(owner).expect(200);
    await http().patch(`${base}/bulk-availability`).set(owner)
      .send({ ids: items.slice(0, 2), isAvailable: false }).expect(200)
      .expect(({ body }) => expect(body.data.updated).toBe(2));
    // An unavailable combo can disappear from the serialized list but still references its items.
    expect(await get('/workspace')).toMatchObject({
      counts: { combos: 1, unavailable: 3 },
      combos: [],
      unresolvedCombos: [{ id: combo.body.data.id, name: 'Lunch', reason: 'Soup is not available' }],
    });
    await http().delete(`${base}/items/${items[0]}`).set(owner).expect(409);
    await http().delete(`${base}/combos/${combo.body.data.id}`).set(owner).expect(200);
    await http().delete(`${base}/items/${items[0]}`).set(owner).expect(200);
  });

  it('keeps product option prices and default pagination with stable ties', async () => {
    await http().post(`${base}/setup`).set(owner).send({ businessCategory: 'retail' }).expect(201);
    const shelf = await category('Shelf');
    const product = await http().post(`${base}/categories/${shelf.id}/items`).set(owner).send({
      name: 'Juice', itemPriceOptions: [{ name: 'Small', priceInr: 25 }, { name: 'Large', priceInr: 50 }],
    }).expect(201);
    const rows = await db.manager.save(Array.from({ length: 20 }, (_, i) => db.manager.create(MenuItem, {
      locationId, categoryId: shelf.id, name: `Pack ${i}`, sortOrder: 5, priceInr: 12,
    })));
    const page = await get('/items');
    expect(page.total).toBe(21);
    expect(page.items).toHaveLength(20);
    expect(page.items[0]).toEqual(product.body.data);
    expect(page.items[0].priceVariants).toMatchObject([{ name: 'Small' }, { name: 'Large' }]);
    const last = await get('/items?page=2');
    expect(last.items).toHaveLength(1);
    expect([...page.items.slice(1), ...last.items].map((item) => item.id)).toEqual(rows.map((r) => r.id).sort());
    expect((await get('/workspace')).categories[0]).toMatchObject({ itemCount: 21, priceVariants: [] });
    await db.manager.save(Array.from({ length: 80 }, (_, i) => db.manager.create(MenuItem, {
      locationId, categoryId: shelf.id, name: `Extra ${i}`, sortOrder: i + 6, priceInr: 10,
    })));
    expect(await get('/workspace')).toMatchObject({ complete: false, categories: [{ itemCount: 101, items: [] }] });
  });

  it('normalizes moves within the complete sibling list and leaves other categories untouched', async () => {
    const a = await category('A', -1);
    const b = await category('B', 7);
    const rows = await db.manager.save([a, a, a, b].map((c, i) => db.manager.create(MenuItem, {
      locationId, categoryId: c.id, name: `Row ${i}`, sortOrder: i * 3,
    })));
    const move = (kind: string, id: string, position: number) =>
      http().post(`${base}/reorder`).set(owner).send({ kind, id, position });
    await move('item', rows[0].id, 4).expect(400);
    await move('item', rows[0].id, 3).expect(201);
    await move('category', b.id, 1).expect(201);
    expect((await get('/workspace')).categories).toMatchObject([{ id: b.id, sortOrder: 1 }, { id: a.id, sortOrder: 2 }]);
    expect((await get('/items')).items).toMatchObject([
      { id: rows[3].id, sortOrder: 9 }, { id: rows[1].id, sortOrder: 1 },
      { id: rows[2].id, sortOrder: 2 }, { id: rows[0].id, sortOrder: 3 },
    ]);
  });

  it('requires membership for reads and manager rights plus all local IDs for writes', async () => {
    const local = await category('Local');
    const item = await db.manager.save(db.manager.create(MenuItem, { locationId, categoryId: local.id, name: 'Local' }));
    const business = await http().post('/api/businesses').set(staff).send({ name: 'Other' }).expect(201);
    const otherId = await newLocation(staff, business.body.data.id);
    const other = `/api/locations/${otherId}/quickmenu`;
    const foreign = await http().post(`${other}/categories`).set(staff).send({ name: 'Foreign' }).expect(201);
    const outside = await db.manager.save(db.manager.create(MenuItem, {
      locationId: otherId, categoryId: foreign.body.data.id, name: 'Foreign',
    }));
    for (const route of ['/workspace', '/items']) {
      await http().get(base + route).expect(401);
      await http().get(other + route).set(owner).expect(404);
      const read = await http().get(base + route).set(staff).expect(200);
      if (route === '/workspace') expect(read.body.data).toMatchObject({ canManage: false, counts: { total: 1 } });
      else expect(read.body.data).toMatchObject({ total: 1, items: [{ id: item.id }] });
    }
    const bulk = (auth: typeof owner, ids: string[]) =>
      http().patch(`${base}/bulk-availability`).set(auth).send({ ids, isAvailable: false });
    const move = (auth: typeof owner, kind: string, id: string) =>
      http().post(`${base}/reorder`).set(auth).send({ kind, id, position: 1 });
    await bulk(staff, [item.id]).expect(403);
    await move(staff, 'item', item.id).expect(403);
    await move(owner, 'item', outside.id).expect(404);
    await move(owner, 'category', foreign.body.data.id).expect(404);
    await bulk(owner, [item.id, outside.id]).expect(404);
    await bulk(owner, Array.from({ length: 101 }, () => randomUUID())).expect(400);
    await bulk(owner, []).expect(400);
    expect((await get(`/items?categoryId=${foreign.body.data.id}`)).total).toBe(0);
    expect((await get('/items')).items[0].isAvailable).toBe(true);
    expect((await http().get(`${other}/items`).set(staff).expect(200)).body.data.items[0].isAvailable).toBe(true);
  });
});
