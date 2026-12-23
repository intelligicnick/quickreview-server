import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './create-test-app';

describe('Auth rate limits', () => {
  let app: INestApplication;

  beforeAll(async () => {
    ({ app } = await createTestApp());
  }, 30000);

  afterAll(async () => {
    await app?.close();
  });

  it(
    'returns 429 after the auth throttle bucket is exhausted',
    async () => {
      let saw429 = false;
      for (let i = 0; i < 25; i += 1) {
        const res = await request(app.getHttpServer())
          .post('/api/auth/forgot-password')
          .send({ email: `limit-${Date.now()}-${i}@example.com` });
        if (res.status === 429) {
          saw429 = true;
          break;
        }
      }
      expect(saw429).toBe(true);
    },
    20_000,
  );
});