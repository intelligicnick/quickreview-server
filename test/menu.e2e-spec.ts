import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { activateTrialPlan } from './billing-test-helpers';
import { createTestApp } from './create-test-app';
import { MemoryMailService } from './memory-mail.service';

describe('QuickMenu (Phase 8)', () => {
  let app: INestApplication;
  let mail: MemoryMailService;

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
  }, 30000);

  afterAll(async () => {
    await app?.close();
  });

  async function verifiedOwnerWithLocation() {
    const email = `menu-${Date.now()}@example.com`;
    const reg = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'Owner', email, password: 'Password1', mobile: '9876543210' })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/auth/verify-email')
      .send({ token: mail.extractToken() })
      .expect(200);
    const token = reg.body.data.accessToken as string;
    const business = await request(app.getHttpServer())
      .post('/api/businesses')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Cafe' })
      .expect(201);
    const location = await request(app.getHttpServer())
      .post(`/api/businesses/${business.body.data.id}/locations`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Main Street', menuMode: 'FOOD' })
      .expect(201);
    return {
      token,
      locationId: location.body.data.id as string,
    };
  }

  it('locks public menu until QuickMenu is active', async () => {
    const { token, locationId } = await verifiedOwnerWithLocation();

    const hub = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickmenu`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const slug = hub.body.data.slug as string;
    expect(hub.body.data.menuUnlocked).toBe(false);
    expect(hub.body.data.copy.pageTitle).toBe('Menu');

    await request(app.getHttpServer()).get(`/api/public/menu/${slug}`).expect(402);

    await activateTrialPlan(app, mail, token, locationId, 'quickmenu_trial');

    const category = await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/categories`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Starters' })
      .expect(201);

    const variants = category.body.data.priceVariants as { id: string }[];
    await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/categories/${category.body.data.id}/items`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Soup',
        priceInr: 120,
        isNonVeg: false,
        variantPrices: variants.map((v) => ({ variantId: v.id, priceInr: 120 })),
      })
      .expect(201);

    const publicMenu = await request(app.getHttpServer())
      .get(`/api/public/menu/${slug}`)
      .expect(200);
    expect(publicMenu.body.data.categories).toHaveLength(1);
    expect(publicMenu.body.data.categories[0].items[0].name).toBe('Soup');

    const hubAfter = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickmenu`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(hubAfter.body.data.publicPath).toBe(`/go/${slug}`);
    const publicHub = await request(app.getHttpServer()).get(`/api/public/go/${slug}`).expect(200);
    expect(publicHub.body.data.menu?.path).toBe(`/menu/${slug}`);
    expect(publicHub.body.data.revisit).toBeNull();
  });

  it('switches copy when menu mode is SERVICES', async () => {
    const { token, locationId } = await verifiedOwnerWithLocation();
    const updated = await request(app.getHttpServer())
      .patch(`/api/locations/${locationId}/quickmenu`)
      .set('Authorization', `Bearer ${token}`)
      .send({ menuMode: 'SERVICES' })
      .expect(200);
    expect(updated.body.data.copy.pageTitle).toBe('Services');
  });

  it('hides empty categories from public menu', async () => {
    const { token, locationId } = await verifiedOwnerWithLocation();
    await activateTrialPlan(app, mail, token, locationId, 'quickmenu_trial');

    await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/categories`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Empty shelf' })
      .expect(201);

    const category = await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/categories`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Mains' })
      .expect(201);

    const variants = category.body.data.priceVariants as { id: string }[];
    await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/categories/${category.body.data.id}/items`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Thali',
        priceInr: 200,
        isNonVeg: false,
        variantPrices: variants.map((v) => ({ variantId: v.id, priceInr: 200 })),
      })
      .expect(201);

    const hub = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickmenu`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(hub.body.data.categories).toHaveLength(2);

    const slug = hub.body.data.slug as string;
    const publicMenu = await request(app.getHttpServer()).get(`/api/public/menu/${slug}`).expect(200);
    expect(publicMenu.body.data.categories).toHaveLength(1);
    expect(publicMenu.body.data.categories[0].name).toBe('Mains');
  });

  it('persists category sort order', async () => {
    const { token, locationId } = await verifiedOwnerWithLocation();
    await activateTrialPlan(app, mail, token, locationId, 'quickmenu_trial');

    const first = await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/categories`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Alpha' })
      .expect(201);
    const second = await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/categories`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Beta' })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/locations/${locationId}/quickmenu/categories/${second.body.data.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ sortOrder: 0 })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/locations/${locationId}/quickmenu/categories/${first.body.data.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ sortOrder: 1 })
      .expect(200);

    const hub = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickmenu`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const names = (hub.body.data.categories as { name: string }[]).map((row) => row.name);
    expect(names).toEqual(['Beta', 'Alpha']);
  });

  it('toggles guest cart on public menu payload', async () => {
    const { token, locationId } = await verifiedOwnerWithLocation();
    await activateTrialPlan(app, mail, token, locationId, 'quickmenu_trial');

    const off = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickmenu`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(off.body.data.menuCartEnabled).toBe(false);

    await request(app.getHttpServer())
      .patch(`/api/locations/${locationId}/quickmenu`)
      .set('Authorization', `Bearer ${token}`)
      .send({ menuCartEnabled: true })
      .expect(200);

    const slug = off.body.data.slug as string;
    const publicMenu = await request(app.getHttpServer()).get(`/api/public/menu/${slug}`).expect(200);
    expect(publicMenu.body.data.menuCartEnabled).toBe(true);
  });

  it('persists guest menu orders and lists them for merchants', async () => {
    const { token, locationId } = await verifiedOwnerWithLocation();
    await activateTrialPlan(app, mail, token, locationId, 'quickmenu_trial');

    const hub = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickmenu`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const slug = hub.body.data.slug as string;

    await request(app.getHttpServer())
      .patch(`/api/locations/${locationId}/quickmenu`)
      .set('Authorization', `Bearer ${token}`)
      .send({ menuCartEnabled: true })
      .expect(200);

    const category = await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/categories`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Mains' })
      .expect(201);

    const variants = category.body.data.priceVariants as { id: string }[];
    const item = await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/categories/${category.body.data.id}/items`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Thali',
        priceInr: 250,
        isNonVeg: false,
        variantPrices: variants.map((v) => ({ variantId: v.id, priceInr: 250 })),
      })
      .expect(201);

    const placed = await request(app.getHttpServer())
      .post(`/api/public/menu/${slug}/orders`)
      .send({
        lines: [
          {
            itemId: item.body.data.id,
            name: 'Thali',
            priceInr: 250,
            qty: 2,
          },
        ],
        idempotencyKey: 'thali-retry',
        note: 'Less spice',
        guestMobile: '9999888877',
      })
      .expect(201);

    expect(placed.body.data.status).toBe('new');
    expect(placed.body.data.totalInr).toBe(500);

    const retry = {
      lines: [{ itemId: item.body.data.id, name: 'Thali', priceInr: 250, qty: 2 }],
      note: 'Less spice', guestMobile: '9999888877', idempotencyKey: 'thali-retry',
    };
    const endpoint = '/api/public/menu/' + slug + '/orders';
    const repeated = await request(app.getHttpServer()).post(endpoint).send(retry).expect(201);
    expect(repeated.body.data.id).toBe(placed.body.data.id);
    await request(app.getHttpServer()).post(endpoint).send({ ...retry, note: 'Changed' }).expect(409);
    const other = await verifiedOwnerWithLocation();
    const otherMenu = '/api/locations/' + other.locationId + '/quickmenu';
    const otherAuth = { Authorization: 'Bearer ' + other.token };
    const otherHub = await request(app.getHttpServer()).get(otherMenu).set(otherAuth).expect(200);
    await request(app.getHttpServer()).patch(otherMenu).set(otherAuth).send({ menuCartEnabled: true }).expect(200);
    await request(app.getHttpServer()).post('/api/public/menu/' + otherHub.body.data.slug + '/orders')
      .send(retry).expect(409);

    const listed = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickmenu/orders`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(listed.body.data).toHaveLength(1);
    expect(listed.body.data[0].guestMobile).toBe('9999888877');

    await request(app.getHttpServer())
      .patch(`/api/locations/${locationId}/quickmenu/orders/${placed.body.data.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'accepted' })
      .expect(200);

    const hubWithOrdersTab = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickmenu`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const tabIds = (hubWithOrdersTab.body.data.copy.tabs as { id: string }[]).map((t) => t.id);
    expect(tabIds).toContain('orders');
  });

  it('prices item extras on guest and merchant orders and rejects unknown extra ids', async () => {
    const { token, locationId } = await verifiedOwnerWithLocation();
    await activateTrialPlan(app, mail, token, locationId, 'quickmenu_trial');

    const hub = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickmenu`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const slug = hub.body.data.slug as string;

    await request(app.getHttpServer())
      .patch(`/api/locations/${locationId}/quickmenu`)
      .set('Authorization', `Bearer ${token}`)
      .send({ menuCartEnabled: true })
      .expect(200);

    const category = await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/categories`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Rice' })
      .expect(201);

    const variants = category.body.data.priceVariants as { id: string }[];
    const item = await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/categories/${category.body.data.id}/items`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Biryani',
        priceInr: 200,
        isNonVeg: false,
        variantPrices: variants.map((v) => ({ variantId: v.id, priceInr: 200 })),
        itemExtras: [
          { name: 'Add ghee', priceInr: 30 },
          { name: 'Without curry patta', priceInr: 0 },
        ],
      })
      .expect(201);

    const gheeId = (item.body.data.extras as { id: string; name: string }[]).find((row) => row.name === 'Add ghee')!.id;

    const guestOrder = await request(app.getHttpServer())
      .post(`/api/public/menu/${slug}/orders`)
      .send({
        lines: [{
          itemId: item.body.data.id,
          name: 'Biryani',
          priceInr: 999,
          qty: 1,
          extraIds: [gheeId],
        }],
      })
      .expect(201);

    expect(guestOrder.body.data.totalInr).toBe(230);
    expect(guestOrder.body.data.lines[0].priceInr).toBe(230);
    expect(guestOrder.body.data.lines[0].extras).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: gheeId, name: 'Add ghee', priceInr: 30 })]),
    );

    const merchantOrder = await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/orders`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        lines: [{
          itemId: item.body.data.id,
          name: 'Biryani',
          priceInr: 999,
          qty: 2,
          extraIds: [gheeId],
        }],
      })
      .expect(201);

    expect(merchantOrder.body.data.totalInr).toBe(460);
    expect(merchantOrder.body.data.orderSource).toBe('merchant');
    expect(merchantOrder.body.data.guestName).toBeNull();

    const named = await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/orders`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        lines: [{ itemId: item.body.data.id, name: 'Biryani', priceInr: 200, qty: 1 }],
        guestName: 'Rahul',
        guestMobile: '9000012345',
      })
      .expect(201);
    expect(named.body.data.guestName).toBe('Rahul');

    await request(app.getHttpServer())
      .post(`/api/public/menu/${slug}/orders`)
      .send({
        lines: [{
          itemId: item.body.data.id,
          name: 'Biryani',
          priceInr: 200,
          qty: 1,
          extraIds: ['00000000-0000-4000-8000-000000000099'],
        }],
      })
      .expect(400);
  });

  it('exposes guest hours, rejects orders while closed, and stores fulfillment fields', async () => {
    const { token, locationId } = await verifiedOwnerWithLocation();
    await activateTrialPlan(app, mail, token, locationId, 'quickmenu_trial');

    const hub = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickmenu`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const slug = hub.body.data.slug as string;

    await request(app.getHttpServer())
      .patch(`/api/locations/${locationId}/quickmenu`)
      .set('Authorization', `Bearer ${token}`)
      .send({ menuCartEnabled: true })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/locations/${locationId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ opensAt: '11:00', closesAt: '23:00' })
      .expect(200);

    const withHours = await request(app.getHttpServer()).get(`/api/public/menu/${slug}`).expect(200);
    expect(withHours.body.data.hours.configured).toBe(true);
    expect(withHours.body.data.hours.opensAt).toBe('11:00');

    const category = await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/categories`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Mains' })
      .expect(201);
    const variants = category.body.data.priceVariants as { id: string }[];
    const item = await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/quickmenu/categories/${category.body.data.id}/items`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Thali',
        priceInr: 250,
        isNonVeg: false,
        variantPrices: variants.map((v) => ({ variantId: v.id, priceInr: 250 })),
      })
      .expect(201);

    const nowIst = new Date(Date.now() + 330 * 60_000);
    const cur = nowIst.getUTCHours() * 60 + nowIst.getUTCMinutes();
    const start = (cur + 180) % (24 * 60);
    const end = (start + 60) % (24 * 60);
    const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    await request(app.getHttpServer())
      .patch(`/api/locations/${locationId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ opensAt: fmt(start), closesAt: fmt(end) })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/public/menu/${slug}/orders`)
      .send({
        lines: [{ itemId: item.body.data.id, name: 'Thali', priceInr: 250, qty: 1 }],
        guestMobile: '9999888877',
        idempotencyKey: 'closed-shop',
      })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/locations/${locationId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ opensAt: null, closesAt: null })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/public/menu/${slug}/orders`)
      .send({
        lines: [{ itemId: item.body.data.id, name: 'Thali', priceInr: 250, qty: 1 }],
        guestMobile: '9999888877',
        fulfillmentType: 'delivery',
        deliveryAddress: '12 MG Road',
        idempotencyKey: 'delivery-thali',
      })
      .expect(400);

    const placed = await request(app.getHttpServer())
      .post(`/api/public/menu/${slug}/orders`)
      .send({
        lines: [{ itemId: item.body.data.id, name: 'Thali', priceInr: 250, qty: 1 }],
        guestMobile: '9999888877',
        guestName: 'Asha',
        fulfillmentType: 'takeaway',
        tableLabel: '3',
        idempotencyKey: 'takeaway-thali',
      })
      .expect(201);

    expect(placed.body.data.fulfillmentType).toBe('takeaway');
    expect(placed.body.data.guestName).toBe('Asha');
    expect(placed.body.data.orderNumber).toBe(1);
  });
});
