import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './create-test-app';
import { activateTrialPlan } from './billing-test-helpers';
import { MemoryMailService } from './memory-mail.service';

describe('Quick CRM API', () => {
  let app: INestApplication;
  let mail: MemoryMailService;

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
  }, 30000);

  afterAll(async () => {
    await app?.close();
  });

  async function ownerWithBusiness() {
    const email = `crm-${Date.now()}@example.com`;
    const reg = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'CRM Owner', email, password: 'Password1', mobile: '9876543210' })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/auth/verify-email')
      .send({ token: mail.extractToken() })
      .expect(200);
    const token = reg.body.data.accessToken as string;
    const business = await request(app.getHttpServer())
      .post('/api/businesses')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'CRM Biz' })
      .expect(201);
    const businessId = business.body.data.id as string;
    const location = await request(app.getHttpServer())
      .post(`/api/businesses/${businessId}/locations`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Store' })
      .expect(201);
    return {
      token,
      businessId,
      locationId: location.body.data.id as string,
    };
  }

  it('blocks CRM without Quick CRM subscription', async () => {
    const { token, businessId } = await ownerWithBusiness();
    await request(app.getHttpServer())
      .get(`/api/businesses/${businessId}/crm`)
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('persists CRM state for entitled business', async () => {
    const { token, businessId, locationId } = await ownerWithBusiness();
    await activateTrialPlan(app, mail, token, locationId, 'quickcrm_trial');

    const empty = await request(app.getHttpServer())
      .get(`/api/businesses/${businessId}/crm`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(empty.body.data.profile).toBeNull();

    const payload = {
      profile: {
        businessName: 'CRM Biz',
        businessType: 'retail',
        ownerName: 'Owner',
        mobile: '9999999999',
        goals: ['customers'],
        onboardedAt: new Date().toISOString(),
      },
      customers: [],
      followUps: [],
      catalog: [],
      quotations: [],
      sales: [],
      payments: [],
      activities: [],
      commerceSync: { lastSyncedAt: null, locationId: null, itemCount: 0 },
    };

    await request(app.getHttpServer())
      .put(`/api/businesses/${businessId}/crm`)
      .set('Authorization', `Bearer ${token}`)
      .send(payload)
      .expect(200);

    const loaded = await request(app.getHttpServer())
      .get(`/api/businesses/${businessId}/crm`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(loaded.body.data.profile?.businessName).toBe('CRM Biz');
  });

  it('rejects cross-tenant CRM access', async () => {
    const alice = await ownerWithBusiness();
    const bob = await ownerWithBusiness();
    await activateTrialPlan(app, mail, alice.token, alice.locationId, 'quickcrm_trial');

    await request(app.getHttpServer())
      .get(`/api/businesses/${alice.businessId}/crm`)
      .set('Authorization', `Bearer ${bob.token}`)
      .expect(404);
  });

  it('imports local backup when server empty', async () => {
    const { token, businessId, locationId } = await ownerWithBusiness();
    await activateTrialPlan(app, mail, token, locationId, 'quickcrm_trial');

    const backup = {
      profile: null,
      customers: [
        {
          id: 'cust-1',
          name: 'Import Test',
          mobile: '9000000001',
          status: 'new',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      followUps: [],
      catalog: [],
      quotations: [],
      sales: [],
      payments: [],
      activities: [],
      commerceSync: { lastSyncedAt: null, locationId: null, itemCount: 0 },
    };

    const res = await request(app.getHttpServer())
      .post(`/api/businesses/${businessId}/crm/import`)
      .set('Authorization', `Bearer ${token}`)
      .send({ state: backup })
      .expect(201);
    expect(res.body.data.imported).toBe(true);
    expect(res.body.data.state.customers).toHaveLength(1);
  });
});