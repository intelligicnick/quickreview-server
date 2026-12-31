import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { Location } from '../src/locations/location.entity';
import { LocationReviewSettings } from '../src/review/location-review-settings.entity';
import { isGroundedDraft, matchingKeywords, ReviewDraftService } from '../src/review/review-draft.service';
import { ReviewEvent } from '../src/review/review-event.entity';
import { ReviewEventKind } from '../src/review/review-event-kind.enum';
import { activateTrialPlan } from './billing-test-helpers';
import { createTestApp } from './create-test-app';
import { MemoryMailService } from './memory-mail.service';

describe('Public QuickReview', () => {
  let app: INestApplication;
  let mail: MemoryMailService;

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
  }, 30000);

  afterAll(async () => {
    await app?.close();
  });

  async function ownerWithLocation() {
    const email = `review-${Date.now()}@example.com`;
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
      .send({
        name: 'Main',
        googleReviewUrl:
          'https://search.google.com/local/writereview?placeid=ChIJTESTPLACEID123',
      })
      .expect(201);
    const hub = await request(app.getHttpServer())
      .get(`/api/locations/${location.body.data.id}/quickreview`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    return {
      token,
      locationId: location.body.data.id as string,
      code: hub.body.data.reviewCode as string,
    };
  }

  it.each([1, 2, 3, 4, 5])('accepts both feedback paths for %i stars', async (stars) => {
    const { token, locationId, code } = await ownerWithLocation();
    await activateTrialPlan(app, mail, token, locationId, 'quickreview_trial');

    const page = await request(app.getHttpServer()).get(`/api/public/r/${code}`).expect(200);
    expect(page.body.data.name).toBe('Main');
    expect(page.body.data.googlePlaceId).toBe('ChIJTESTPLACEID123');

    await request(app.getHttpServer())
      .post(`/api/public/r/${code}/events`)
      .send({ type: 'star', stars })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/public/r/${code}/events`)
      .send({ type: 'private', stars, message: 'Wait was too long', guestPhone: '9876543210' })
      .expect(200);

    const inbox = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/inbox`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(inbox.body.data).toHaveLength(1);
    expect(inbox.body.data[0].message).toBe('Wait was too long');
    expect(inbox.body.data[0]).not.toHaveProperty('guestPhone');
    const stored = await app.get(DataSource).getRepository(ReviewEvent).findOneByOrFail({ id: inbox.body.data[0].id });
    expect(stored.guestPhone).toBeNull();

    await request(app.getHttpServer())
      .post(`/api/public/r/${code}/events`)
      .send({ type: 'star', stars })
      .expect(200);

    const drafts = await request(app.getHttpServer())
      .post(`/api/public/r/${code}/suggestions`)
      .send({
        stars,
        frameSessionId: `session-${stars}`,
        answers: [
          { question: 'How was it?', answer: 'the coffee was cold' },
          { question: 'Anything else?', answer: 'We waited 20 minutes' },
        ],
      })
      .expect(200);
    expect(drafts.body.data.suggestions).toEqual([
      'The coffee was cold. We waited 20 minutes.',
      'Main: We waited 20 minutes. The coffee was cold.',
    ]);

    await request(app.getHttpServer())
      .post(`/api/public/r/${code}/events`)
      .send({ type: 'google_open', stars })
      .expect(200);

    const hub = await request(app.getHttpServer())
      .get(`/api/locations/${locationId}/quickreview`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(hub.body.data.stats.privateFeedback).toBe(1);
    expect(hub.body.data.stats.googleOpens).toBe(1);
    expect(hub.body.data.publicPath).toBe(`/r/${code}`);
  });

  it('keeps private feedback anonymous, including for older clients', async () => {
    const { token, locationId, code } = await ownerWithLocation();
    await activateTrialPlan(app, mail, token, locationId, 'quickreview_trial');
    const http = request(app.getHttpServer());
    const auth = { Authorization: `Bearer ${token}` };
    const base = `/api/locations/${locationId}`;
    const events = app.get(DataSource).getRepository(ReviewEvent);
    const settings = app.get(DataSource).getRepository(LocationReviewSettings);

    const saved = await http
      .patch(`${base}/quickreview/settings`)
      .set(auth)
      .send({ keywords: ['coffee'], askUnhappyPhone: false })
      .expect(200);
    expect(saved.body.data).toMatchObject({ keywords: ['coffee'], askUnhappyPhone: false });
    // The legacy column keeps its stored value.
    expect((await settings.findOneByOrFail({ locationId })).askUnhappyPhone).toBe(true);

    expect((await http.get(`${base}/quickreview/settings`).set(auth)).body.data.askUnhappyPhone).toBe(false);
    expect((await http.get(`${base}/quickreview`).set(auth)).body.data.askUnhappyPhone).toBe(false);
    expect((await http.get(`/api/public/r/${code}`)).body.data.askUnhappyPhone).toBe(false);

    const row = await events.save(
      events.create({
        locationId,
        kind: ReviewEventKind.PRIVATE_FEEDBACK,
        stars: 2,
        message: 'Too noisy',
        guestPhone: '9123456780',
      }),
    );
    const inbox = await http.get(`${base}/inbox`).set(auth).expect(200);
    expect(inbox.body.data[0].message).toBe('Too noisy');
    expect(inbox.body.data[0]).not.toHaveProperty('guestPhone');
    expect((await events.findOneByOrFail({ id: row.id })).guestPhone).toBe('9123456780');
  });
});

describe('Review drafts', () => {
  const answers = [{ question: 'How was it?', answer: 'The biryani was cold and the waiter was slow' }];
  const location = { name: 'Garden Cafe' } as Location;
  const service = new ReviewDraftService(new ConfigService({ GEMINI_API_KEY: 'test-key' }));

  afterEach(() => jest.restoreAllMocks());

  function mockGemini(drafts: string[]) {
    return jest.spyOn(global, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(drafts) }] } }] })),
    );
  }

  it('drops drafts that add content', () => {
    expect(isGroundedDraft('The waiter was slow and the biryani was cold.', answers, 'Garden Cafe')).toBe(true);
    expect(isGroundedDraft('The biryani was cold. I recommend it.', answers, 'Garden Cafe')).toBe(false);
    expect(isGroundedDraft('The biryani was cold for 30 minutes.', answers, 'Garden Cafe')).toBe(false);
    expect(isGroundedDraft('Lovely music, cosy seating and parking outside.', answers, 'Garden Cafe')).toBe(false);
  });

  it('only passes on keywords the guest wrote', async () => {
    expect(matchingKeywords(['biryani', 'rooftop seating'], answers)).toEqual(['biryani']);
    const fetchMock = mockGemini([
      'Amazing biryani, highly recommend!',
      'The waiter was slow and the biryani was cold.',
      'At Garden Cafe the biryani was cold and the waiter was slow.',
    ]);
    const drafts = await service.suggestDrafts(location, 1, ['biryani', 'rooftop seating'], answers);
    expect(drafts).toEqual([
      'The waiter was slow and the biryani was cold.',
      'At Garden Cafe the biryani was cold and the waiter was slow.',
    ]);
    const prompt = String(fetchMock.mock.calls[0][1]?.body);
    expect(prompt).toContain('1/5');
    expect(prompt).not.toContain('rooftop seating');
  });

  it('falls back to the guest’s own words', async () => {
    mockGemini(['Best biryani in town!']);
    const drafts = await service.suggestDrafts(location, 5, [], answers);
    expect(drafts[0]).toBe('The biryani was cold and the waiter was slow.');
    expect(await service.suggestDrafts(location, 5, [], [])).toEqual([]);
  });
});
