import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Repository } from 'typeorm';
import { User } from '../src/users/user.entity';
import { activateTrialPlan } from './billing-test-helpers';
import { createTestApp } from './create-test-app';
import { MemoryMailService } from './memory-mail.service';

describe('Polish — QR claim & AI drafts', () => {
  let app: INestApplication;
  let mail: MemoryMailService;
  let users: Repository<User>;

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
    users = app.get(getRepositoryToken(User));
  }, 30000);

  afterAll(async () => {
    await app?.close();
  });

  async function ownerWithLocation() {
    const email = `polish-${Date.now()}@example.com`;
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
      .send({ name: 'Shop' })
      .expect(201);
    const location = await request(app.getHttpServer())
      .post(`/api/businesses/${business.body.data.id}/locations`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Front' })
      .expect(201);
    return { token, locationId: location.body.data.id as string };
  }

  async function superAdminToken() {
    const email = `admin-polish-${Date.now()}@example.com`;
    const reg = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'Admin', email, password: 'Password1', mobile: '9876543210' })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/auth/verify-email')
      .send({ token: mail.extractToken() })
      .expect(200);
    await users.update({ id: reg.body.data.user.id }, { isSuperAdmin: true });
    return reg.body.data.accessToken as string;
  }

  async function qrRowByCode(adminToken: string, code: string) {
    const list = await request(app.getHttpServer())
      .get('/api/admin/qr-codes')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const row = (list.body.data as { id: string; code: string }[]).find((item) => item.code === code);
    if (!row) throw new Error(`QR code ${code} not found in admin list`);
    return row;
  }

  async function markPrinted(adminToken: string, codeId: string) {
    await request(app.getHttpServer())
      .patch(`/api/admin/qr-codes/${codeId}/printed`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isPrinted: true })
      .expect(200);
  }

  it('resolves and claims a standee QR to review page', async () => {
    const adminToken = await superAdminToken();
    const { token, locationId } = await ownerWithLocation();

    const batch = await request(app.getHttpServer())
      .post('/api/admin/qr-codes/batches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ size: 1 })
      .expect(201);
    const code = batch.body.data.codes[0] as string;
    await markPrinted(adminToken, (await qrRowByCode(adminToken, code)).id);

    await request(app.getHttpServer()).get(`/api/public/q/${code}`).expect(200);

    const claim = await request(app.getHttpServer())
      .post(`/api/locations/${locationId}/qr-codes/claim`)
      .set('Authorization', `Bearer ${token}`)
      .send({ code, kind: 'review' })
      .expect(201);
    expect(claim.body.data.targetUrl).toContain('/r/');
  });

  it('enforces printed standee assignment rules for admin', async () => {
    const adminToken = await superAdminToken();
    const { locationId } = await ownerWithLocation();

    const batch = await request(app.getHttpServer())
      .post('/api/admin/qr-codes/batches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ size: 2 })
      .expect(201);
    const [codeA, codeB] = batch.body.data.codes as string[];
    const rowA = await qrRowByCode(adminToken, codeA);
    const rowB = await qrRowByCode(adminToken, codeB);

    const unprinted = await request(app.getHttpServer())
      .post(`/api/admin/qr-codes/${rowA.id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ locationId, kind: 'review' })
      .expect(400);
    expect(unprinted.body.error.message).toMatch(/printed/i);

    await markPrinted(adminToken, rowA.id);
    await markPrinted(adminToken, rowB.id);

    await request(app.getHttpServer())
      .post(`/api/admin/qr-codes/${rowA.id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ locationId, kind: 'review' })
      .expect(201);

    const second = await request(app.getHttpServer())
      .post(`/api/admin/qr-codes/${rowB.id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ locationId, kind: 'menu' })
      .expect(400);
    expect(second.body.error.message).toMatch(/printed standee/i);

    await request(app.getHttpServer())
      .post(`/api/admin/qr-codes/${rowB.id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ locationId, kind: 'menu', replacePrinted: true })
      .expect(201);

    const replaced = await request(app.getHttpServer())
      .get('/api/admin/qr-codes')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const replacedRows = replaced.body.data as { id: string; locationId: string | null }[];
    expect(replacedRows.find((row) => row.id === rowA.id)?.locationId).toBeNull();
    expect(replacedRows.find((row) => row.id === rowB.id)?.locationId).toBe(locationId);

    const locked = await request(app.getHttpServer())
      .post(`/api/admin/qr-codes/${rowB.id}/unassign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
    expect(locked.body.error.message).toMatch(/cannot be unassigned/i);
  });

  it('replaces a merchant standee when the current QR is not printed', async () => {
    const adminToken = await superAdminToken();
    const { locationId } = await ownerWithLocation();

    const batch = await request(app.getHttpServer())
      .post('/api/admin/qr-codes/batches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ size: 3 })
      .expect(201);
    const [codeA, codeB, codeC] = batch.body.data.codes as string[];
    const rowA = await qrRowByCode(adminToken, codeA);
    const rowB = await qrRowByCode(adminToken, codeB);
    const rowC = await qrRowByCode(adminToken, codeC);

    await markPrinted(adminToken, rowA.id);
    await request(app.getHttpServer())
      .post(`/api/admin/qr-codes/${rowA.id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ locationId, kind: 'review' })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/admin/qr-codes/${rowA.id}/printed`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isPrinted: false })
      .expect(200);

    await markPrinted(adminToken, rowB.id);
    await request(app.getHttpServer())
      .post(`/api/admin/qr-codes/${rowB.id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ locationId, kind: 'review' })
      .expect(201);

    const list = await request(app.getHttpServer())
      .get('/api/admin/qr-codes')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const rows = list.body.data as { id: string; locationId: string | null }[];
    expect(rows.find((row) => row.id === rowA.id)?.locationId).toBeNull();
    expect(rows.find((row) => row.id === rowB.id)?.locationId).toBe(locationId);

    await markPrinted(adminToken, rowC.id);
    const blocked = await request(app.getHttpServer())
      .post(`/api/admin/qr-codes/${rowC.id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ locationId, kind: 'menu' })
      .expect(400);
    expect(blocked.body.error.message).toMatch(/printed standee/i);
  });

  it('issues a merchant digital QR when QuickReview trial activates', async () => {
    const { token, locationId } = await ownerWithLocation();
    await activateTrialPlan(app, mail, token, locationId, 'quickreview_trial');

    const list = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/qr-codes`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const digital = (list.body.data as { isMerchantDigital: boolean; code: string }[]).find(
      (row) => row.isMerchantDigital,
    );
    expect(digital?.code).toMatch(/^[A-Z0-9]{8}$/);

    const resolve = await request(app.getHttpServer()).get(`/api/public/q/${digital!.code}`).expect(200);
    expect(resolve.body.data.assigned).toBe(true);
    expect(resolve.body.data.targetUrl).toContain('/r/');
  });

  it('returns AI draft suggestions using saved keywords', async () => {
    const { token, locationId } = await ownerWithLocation();
    await activateTrialPlan(app, mail, token, locationId, 'quickreview_trial');

    await request(app.getHttpServer())
      .patch(`/api/locations/${locationId}/quickreview/settings`)
      .set('Authorization', `Bearer ${token}`)
      .send({ keywords: ['biryani', 'quick seating'] })
      .expect(200);

    const hub = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickreview`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const reviewCode = hub.body.data.reviewCode as string;

    const drafts = await request(app.getHttpServer())
      .post(`/api/public/r/${reviewCode}/suggestions`)
      .send({
        stars: 5,
        answers: [
          { question: 'What did you enjoy most?', answer: 'The biryani and quick seating' },
        ],
      })
      .expect(200);
    expect(drafts.body.data.suggestions.length).toBe(2);
    expect(drafts.body.data.generationsRemaining).toBe(1);
  });

  it('limits public review framing to two generations per session', async () => {
    const { token, locationId } = await ownerWithLocation();
    await activateTrialPlan(app, mail, token, locationId, 'quickreview_trial');

    const hub = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickreview`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const reviewCode = hub.body.data.reviewCode as string;
    const sessionId = 'e2e-frame-session';
    const body = {
      stars: 5,
      frameSessionId: sessionId,
      answers: [{ question: 'What stood out?', answer: 'Friendly team and fair pricing' }],
    };

    await request(app.getHttpServer())
      .post(`/api/public/r/${reviewCode}/suggestions`)
      .send(body)
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/public/r/${reviewCode}/suggestions`)
      .send({ ...body, excludeDrafts: ['first', 'second'] })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/public/r/${reviewCode}/suggestions`)
      .send(body)
      .expect(429);
  });

  it('loads QuickDesign hub for a location', async () => {
    const { token, locationId } = await ownerWithLocation();
    await activateTrialPlan(app, mail, token, locationId, 'quickreview_trial');

    const hub = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickdesign`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(hub.body.data.locationName).toBeTruthy();
    expect(Array.isArray(hub.body.data.posters)).toBe(true);
  });

  it('rejects suggestions requests without answers', async () => {
    const { token, locationId } = await ownerWithLocation();
    await activateTrialPlan(app, mail, token, locationId, 'quickreview_trial');

    const hub = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickreview`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const reviewCode = hub.body.data.reviewCode as string;

    await request(app.getHttpServer())
      .post(`/api/public/r/${reviewCode}/suggestions`)
      .send({ stars: 5 })
      .expect(400);
  });
});
