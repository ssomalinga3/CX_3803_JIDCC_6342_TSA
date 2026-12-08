import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { inArray } from 'drizzle-orm';
import { createApp } from '../src/app.js';
import { withDatabase } from '../src/db/client.js';
import { observation, reportSubmission } from '../src/db/schema.js';
import { localDatabaseUrl } from '../scripts/local-config.mjs';
import { createOwnerReportsRepository } from '../src/modules/reports/owner-reports.repo.js';
import { createOwnerReportsService } from '../src/modules/reports/owner-reports.js';
import { createSubmissionsRepository } from '../src/modules/reports/submissions.repo.js';
import { createReportSubmissionService } from '../src/modules/reports/submissions.js';
import { DEVELOPMENT_REPORT_CATEGORIES } from '../src/modules/reports/report-input.js';
import type { StoredPhoto } from '../src/modules/reports/photo-storage.js';
import { samplePng } from './fixtures/photos.js';

const integration = process.env.GIS_INTEGRATION === '1' ? describe : describe.skip;
integration('owner report HTTP reads with real PostGIS', () => {
  const database = localDatabaseUrl();
  const submissions: string[] = [],
    observations: string[] = [];
  const objects = new Map<string, StoredPhoto>();
  const store = {
    put: async (key: string, photo: StoredPhoto) => {
      objects.set(key, photo);
    },
    get: async (key: string) => objects.get(key) ?? null,
    delete: async (key: string) => {
      objects.delete(key);
    },
    presignGet: async (_key: string, seconds: number) =>
      `https://test.s3.us-east-2.amazonaws.com/${_key}?expires=${seconds}`,
  };
  const reporting = createReportSubmissionService({
    repository: createSubmissionsRepository(() => database, 30_000),
    photos: store,
    categories: DEVELOPMENT_REPORT_CATEGORIES,
    development: true,
  });
  const history = createOwnerReportsService(
    createOwnerReportsRepository(() => database),
    store,
    DEVELOPMENT_REPORT_CATEGORIES,
  );
  const app = createApp({ reporting, reportHistory: history });
  async function submit() {
    const client_submission_id = randomUUID(),
      secret = randomBytes(32).toString('hex');
    submissions.push(client_submission_id);
    const response = await request(app)
      .post('/api/v1/observations')
      .set('Authorization', `Bearer ${secret}`)
      .field(
        'metadata',
        JSON.stringify({
          client_submission_id,
          category_id: 'dev-environmental',
          captured_at: '2026-12-07T12:00:00.000Z',
          location: null,
          location_unavailable_reason: 'not_shared',
          delivery_mode: 'custom',
          custom_recipients: ['synthetic@example.test'],
          note: 'Synthetic My Reports privacy check',
        }),
      )
      .attach('images', samplePng(), { filename: 'synthetic.png', contentType: 'image/png' });
    expect(response.status).toBe(201);
    observations.push(response.body.observation_id);
    return { secret, receipt: response.body };
  }
  afterAll(async () => {
    await withDatabase(database, async (db) => {
      if (observations.length)
        await db.delete(observation).where(inArray(observation.observationId, observations));
      if (submissions.length)
        await db
          .delete(reportSubmission)
          .where(inArray(reportSubmission.clientSubmissionId, submissions));
    });
  });
  it('reads the accepted report and photo with the original secret and denies another guest or administrator claim', async () => {
    const a = await submit(),
      b = await submit();
    const base = `/api/v1/observations/${a.receipt.observation_id}`;
    const own = await request(app).get(base).set('Authorization', `Bearer ${a.secret}`);
    expect(own.status).toBe(200);
    expect(own.body).toMatchObject({
      ...a.receipt,
      category_id: 'dev-environmental',
      note: 'Synthetic My Reports privacy check',
      location: null,
      notifications: [{ recipient: 'synthetic@example.test', state: 'pending' }],
      photos: [{ position: 0 }],
    });
    expect(JSON.stringify(own.body)).not.toContain(a.secret);
    const photo = await request(app)
      .get(`${base}/photos/0`)
      .set('Authorization', `Bearer ${a.secret}`);
    expect(photo.status).toBe(200);
    expect(photo.body.url).toContain('expires=60');
    for (const suffix of ['', '/photos/0']) {
      const denied = await request(app)
        .get(base + suffix)
        .set('Authorization', `Bearer ${b.secret}`)
        .set('x-role', 'Administrator');
      expect(denied.status).toBe(404);
      expect(denied.headers['cache-control']).toBe('no-store');
    }
  });
  it('never interprets a nullable account reference or staff role header as guest authorization', async () => {
    const id = randomUUID();
    observations.push(id);
    await withDatabase(database, (db) =>
      db.insert(observation).values({
        observationId: id,
        clientSubmissionId: randomUUID(),
        accountId: 'synthetic-future-account',
        payloadDigest: 'a'.repeat(64),
        categoryId: 'dev-human',
        capturedAt: new Date(),
        locationUnavailableReason: 'not_shared',
        deliveryMode: 'custom',
        recipients: ['synthetic@example.test'],
      }),
    );
    const response = await request(app)
      .get(`/api/v1/observations/${id}`)
      .set('Authorization', `Bearer ${'a'.repeat(64)}`)
      .set('x-role', 'Administrator');
    expect(response.status).toBe(404);
  });
});
