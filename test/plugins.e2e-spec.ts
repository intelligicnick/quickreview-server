import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createTestApp } from './create-test-app';
import { MemoryMailService } from './memory-mail.service';
import { User } from '../src/users/user.entity';
import { PluginRegistry } from '../src/plugins/entities/plugin-registry.entity';
import { PluginPublicationStatus } from '../src/plugins/enums/plugin-publication-status.enum';

describe('Plugin store', () => {
  let app: INestApplication;
  let mail: MemoryMailService;
  let users: Repository<User>;
  let registry: Repository<PluginRegistry>;

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
    users = app.get(getRepositoryToken(User));
    registry = app.get(getRepositoryToken(PluginRegistry));
  }, 30000);

  afterAll(async () => {
    await app?.close();
  });

  async function ownerWithBusiness(prefix: string) {
    const email = `${prefix}-${Date.now()}@example.com`;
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
      .send({ name: `${prefix} Biz` })
      .expect(201);
    const businessId = business.body.data.id as string;
    const location = await request(app.getHttpServer())
      .post(`/api/businesses/${businessId}/locations`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Store' })
      .expect(201);
    return { token, businessId, locationId: location.body.data.id as string };
  }

  async function superAdminToken() {
    const email = `sa-plugins-${Date.now()}@example.com`;
    const reg = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'SA', email, password: 'Password1', mobile: '9876501234' })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/auth/verify-email')
      .send({ token: mail.extractToken() })
      .expect(200);
    await users.update({ id: reg.body.data.user.id }, { isSuperAdmin: true });
    return reg.body.data.accessToken as string;
  }

  it('publishes plugin and lets business A install without affecting B', async () => {
    const adminToken = await superAdminToken();
    const list = await request(app.getHttpServer())
      .get('/api/admin/plugins')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const demo = list.body.data.find(
      (p: { slug: string }) => p.slug === 'whatsapp-review-template',
    );
    expect(demo).toBeDefined();

    await request(app.getHttpServer())
      .post(`/api/admin/plugins/${demo.id}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);

    const alice = await ownerWithBusiness('alice');
    const bob = await ownerWithBusiness('bob');

    const storeAlice = await request(app.getHttpServer())
      .get(`/api/businesses/${alice.businessId}/plugins/store`)
      .set('Authorization', `Bearer ${alice.token}`)
      .expect(200);
    expect(storeAlice.body.data.some((p: { slug: string }) => p.slug === 'whatsapp-review-template')).toBe(
      true,
    );

    await request(app.getHttpServer())
      .post(`/api/businesses/${alice.businessId}/plugins/whatsapp-review-template/install`)
      .set('Authorization', `Bearer ${alice.token}`)
      .expect(201);

    const bobStore = await request(app.getHttpServer())
      .get(`/api/businesses/${bob.businessId}/plugins/store`)
      .set('Authorization', `Bearer ${bob.token}`)
      .expect(200);
    const bobRow = bobStore.body.data.find(
      (p: { slug: string }) => p.slug === 'whatsapp-review-template',
    );
    expect(bobRow.installed).toBe(false);

    const contrib = await request(app.getHttpServer())
      .get(
        `/api/businesses/${alice.businessId}/plugins/contrib?surface=quickreview.qr&locationId=${alice.locationId}`,
      )
      .set('Authorization', `Bearer ${alice.token}`)
      .expect(200);
    expect(contrib.body.data.length).toBeGreaterThan(0);
  });

  it('rejects cross-tenant plugin config', async () => {
    const alice = await ownerWithBusiness('iso-a');
    const bob = await ownerWithBusiness('iso-b');
    const adminToken = await superAdminToken();
    const row = await registry.findOne({ where: { slug: 'whatsapp-review-template' } });
    if (row && row.publicationStatus !== PluginPublicationStatus.PUBLISHED) {
      await request(app.getHttpServer())
        .post(`/api/admin/plugins/${row.id}/publish`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);
    }
    await request(app.getHttpServer())
      .post(`/api/businesses/${alice.businessId}/plugins/whatsapp-review-template/install`)
      .set('Authorization', `Bearer ${alice.token}`)
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/businesses/${bob.businessId}/plugins/whatsapp-review-template/config`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ config: { messageTemplate: 'hack' } })
      .expect(404);
  });

  it('honours PLUGINS_ENABLED=false', async () => {
    const prev = process.env.PLUGINS_ENABLED;
    process.env.PLUGINS_ENABLED = 'false';
  try {
      const { token, businessId } = await ownerWithBusiness('kill');
      const contrib = await request(app.getHttpServer())
        .get(`/api/businesses/${businessId}/plugins/contrib?surface=quickreview.qr`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(contrib.body.data).toEqual([]);
    } finally {
      if (prev === undefined) delete process.env.PLUGINS_ENABLED;
      else process.env.PLUGINS_ENABLED = prev;
    }
  });
});