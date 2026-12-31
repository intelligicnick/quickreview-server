import { INestApplication } from '@nestjs/common';
import { activateTrialPlan } from './billing-test-helpers';
import { DataSource } from 'typeorm';
import { Location } from '../src/locations/location.entity';
import { BusinessCategory } from '../src/catalog/business-category.enum';
import request from 'supertest';
import { createTestApp } from './create-test-app';
import { MemoryMailService } from './memory-mail.service';

describe('Restaurant Suite', () => {
  let app: INestApplication;
  let mail: MemoryMailService;
  const guest = '/api/public/menu/nonexistent-slug/restaurant';

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
  }, 30000);

  afterAll(async () => {
    await app?.close();
  });

  it('does not resolve a missing table token', async () => {
    const res = await request(app.getHttpServer()).get(guest + '/table-context').expect(200);
    expect(res.body.data.ok).toBe(false);
  });

  it('validates guest assistance before starting a session', async () => {
    const api = request(app.getHttpServer());
    await api.post(guest + '/assistance').send({ requestType: 'water' }).expect(400);
    await api.post(guest + '/assistance').send({
      tableToken: 'abc', requestType: 'custom', customText: 'x'.repeat(501),
    }).expect(400);
    await api.post(guest + '/assistance').send({ tableToken: 'abc', requestType: 'water' }).expect(404);
  });

  it('validates manager and waiter inputs and requires an active plugin', async () => {
    const api = request(app.getHttpServer());
    const reg = await api.post('/api/auth/register')
      .send({ name: 'Owner', email: 'floor@example.com', password: 'Password1', mobile: '9876543210' })
      .expect(201);
    await api.post('/api/auth/verify-email').send({ token: mail.extractToken() }).expect(200);
    const auth = { Authorization: 'Bearer ' + reg.body.data.accessToken };
    const biz = await api.post('/api/businesses').set(auth).send({ name: 'Cafe' }).expect(201);
    const loc = await api.post('/api/businesses/' + biz.body.data.id + '/locations')
      .set(auth).send({ name: 'Cafe' }).expect(201);
    const base = '/api/locations/' + loc.body.data.id + '/restaurant';
    await api.get(base + '/tables').expect(401);
    await api.post(base + '/tables').set(auth).send({ label: '  ' }).expect(400);
    await api.post(base + '/tables').set(auth).send({ label: 'A', capacity: 0 }).expect(400);
    await api.post(base + '/waiter/orders').set(auth).send({ lines: [] }).expect(400);
    await api.patch(base + '/modules/unknown').set(auth).send({ enabled: true }).expect(400);
    await api.patch(base + '/modules/table_qr').set(auth).send({ enabled: 'false' }).expect(400);
    await api.get(base + '/live-tables').set(auth).expect(404);

    await app.get(DataSource).getRepository(Location).update(loc.body.data.id, {
      businessCategory: BusinessCategory.RESTAURANT, slug: 'audit-cafe',
    });
    await api.post('/api/businesses/' + biz.body.data.id + '/plugins/quickcommerce-restaurant-suite/install')
      .set(auth).expect(201);
    const created = await api.post(base + '/tables').set(auth).send({ label: 'A' }).expect(201);
    const table = created.body.data;
    const publicPath = '/api/public/menu/audit-cafe/restaurant';
    const context = await api.get(publicPath + '/table-context?t=' + table.qrToken).expect(200);
    expect(context.body.data.assistanceEnabled).toBe(true);
    await api.post(publicPath + '/assistance')
      .send({ tableToken: table.qrToken, requestType: 'water' }).expect(201);
    const pending = await api.get(base + '/assistance/pending').set(auth).expect(200);
    expect(pending.body.data[0].tableId).toBe(table.id);
    const update = base + '/assistance/' + pending.body.data[0].id;
    await api.patch(update).set(auth).send({ status: 'invalid' }).expect(400);
    await api.patch(update).set(auth).send({ status: 'completed' }).expect(200);
    const after = await api.get(base + '/assistance/pending').set(auth).expect(200);
    expect(after.body.data).toEqual([]);
    await api.post(base + '/tables/' + table.id + '/rotate-token').set(auth).expect(201);
    const stale = await api.get(publicPath + '/table-context?t=' + table.qrToken).expect(200);
    expect(stale.body.data.ok).toBe(false);

    await activateTrialPlan(app, mail, reg.body.data.accessToken, loc.body.data.id, 'quickmenu_trial');
    const menu = '/api/locations/' + loc.body.data.id + '/quickmenu';
    const category = await api.post(menu + '/categories').set(auth).send({ name: 'Drinks' }).expect(201);
    const item = await api.post(menu + '/categories/' + category.body.data.id + '/items')
      .set(auth).send({
        name: 'Tea', priceInr: 50, isNonVeg: false,
        variantPrices: category.body.data.priceVariants.map((v: { id: string }) => ({
          variantId: v.id, priceInr: 50,
        })),
      }).expect(201);
    const order = await api.post(base + '/waiter/orders').set(auth).send({
      tableId: table.id,
      lines: [{ itemId: item.body.data.id, name: 'Tea', priceInr: 1, qty: 2 }],
    }).expect(201);
    expect(order.body.data.totalInr).toBe(100);
    const bill = await api.post(base + '/sessions/' + order.body.data.tableSessionId + '/bill')
      .set(auth).send({ tipInr: 10 }).expect(201);
    expect(bill.body.data.totalInr).toBe(100);
    const settle = base + '/bills/' + bill.body.data.id + '/settle';
    const billPath = base + '/sessions/' + order.body.data.tableSessionId + '/bill';
    const extra = await api.post(base + '/waiter/orders').set(auth).send({
      tableId: table.id,
      lines: [{ itemId: item.body.data.id, name: 'Tea', priceInr: 50, qty: 1 }],
    }).expect(201);
    await api.post(settle).set(auth).expect(409);
    await api.post(billPath).set(auth).send({}).expect(409);
    await api.post(billPath).set(auth).send({ reviewedOrderIds: [order.body.data.id] }).expect(409);
    const review = await api.get(billPath).set(auth).expect(200);
    expect(review.body.data.changed).toBe(true);
    expect(review.body.data.totalInr).toBe(150);
    const revised = await api.post(billPath).set(auth)
      .send({ reviewedOrderIds: [order.body.data.id, extra.body.data.id] }).expect(201);
    expect(revised.body.data.id).toBe(bill.body.data.id);
    expect(revised.body.data.tipInr).toBe(10);
    expect(revised.body.data.totalInr).toBe(150);
    await api.post(settle).set(auth).send({ reviewedOrderIds: [order.body.data.id] }).expect(409);
    const settled = await api.post(settle).set(auth).expect(201);
    const retry = await api.post(settle).set(auth).expect(201);
    expect(retry.body.data.settledAt).toBe(settled.body.data.settledAt);
    const live = await api.get(base + '/live-tables').set(auth).expect(200);
    expect(live.body.data[0].floorStatus).toBe('available');
    const orders = await api.get(menu + '/orders').set(auth).expect(200);
    expect(orders.body.data[0].status).toBe('completed');
  });
});
