import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { jest } from '@jest/globals';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createOwnerReportsService } from '../src/modules/reports/owner-reports.js';
import type { OwnerReportsRepository } from '../src/modules/reports/owner-reports.repo.js';
import { createPhotoService, type StoredPhoto } from '../src/modules/reports/photo-storage.js';
import { sampleJpeg } from './fixtures/photos.js';

async function setup() {
  const secret = randomBytes(32).toString('hex');
  const otherSecret = randomBytes(32).toString('hex');
  const observationId = randomUUID(),
    clientSubmissionId = randomUUID();
  const digest = createHash('sha256').update(Buffer.from(secret, 'hex')).digest('hex');
  const objects = new Map<string, StoredPhoto>();
  const get = jest.fn(async (key: string) => objects.get(key) ?? null);
  const presignGet = jest.fn(
    async (key: string, seconds: number) =>
      `https://private.s3.us-east-2.amazonaws.com/${key}?seconds=${seconds}&signature=synthetic`,
  );
  const store = {
    put: async (key: string, photo: StoredPhoto) => {
      objects.set(key, photo);
    },
    get,
    delete: async (key: string) => {
      objects.delete(key);
    },
    presignGet,
  };
  const [photo] = await createPhotoService(store).stage(
    { submissionId: clientSubmissionId, guestSecret: secret },
    [
      (async function* () {
        yield sampleJpeg();
      })(),
    ],
  );
  const record = {
    observationId,
    clientSubmissionId,
    categoryId: 'dev-human',
    capturedAt: new Date('2026-12-07T12:00:00Z'),
    acceptedAt: new Date('2026-12-07T12:01:00Z'),
    note: 'Private synthetic note',
    location: null,
    locationReason: 'not_shared',
    recipients: ['synthetic@example.test'],
    notifications: [{ recipient: 'synthetic@example.test', state: 'pending' as const }],
    photos: [{ position: 0, objectKey: photo!.objectKey }],
  };
  const find = jest
    .fn<OwnerReportsRepository['find']>()
    .mockImplementation(async (id, proof) =>
      id === observationId && proof === digest ? record : undefined,
    );
  const service = createOwnerReportsService(
    { find },
    store,
    [{ category_id: 'dev-human', name: 'Human observation', pillar: 'Human' }],
    () => Date.parse('2026-12-07T13:00:00Z'),
  );
  const app = createApp({ reportHistory: service });
  return {
    app,
    secret,
    otherSecret,
    observationId,
    clientSubmissionId,
    digest,
    get,
    presignGet,
    find,
    record,
  };
}

test('requires a 64-hex bearer token before any repository or photo access', async () => {
  const test = await setup();
  for (const suffix of ['', '/photos/0']) {
    for (const token of [
      '',
      'Bearer short',
      `Bearer ${'z'.repeat(64)}`,
      `Bearer ${'a'.repeat(63)}`,
    ]) {
      const response = await request(test.app)
        .get(`/api/v1/observations/${test.observationId}${suffix}`)
        .set('Authorization', token);
      expect(response.status).toBe(401);
      expect(response.headers['cache-control']).toBe('no-store');
    }
  }
  expect(test.find).not.toHaveBeenCalled();
  expect(test.get).not.toHaveBeenCalled();
});

test('returns the same generic 404 for other guests, staff claims, unknown IDs and arbitrary photo paths', async () => {
  const test = await setup();
  const paths = [
    test.observationId,
    `${test.observationId}/photos/0`,
    `${randomUUID()}/photos/0`,
    randomUUID(),
    'invalid',
    `${test.observationId}/photos/999`,
  ];
  for (const id of paths) {
    const response = await request(test.app)
      .get(`/api/v1/observations/${id}`)
      .set('Authorization', `Bearer ${test.otherSecret}`)
      .set('x-role', 'Administrator');
    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Resource not found', fields: {} },
    });
    expect(JSON.stringify(response.body)).not.toContain(test.record.note);
  }
  expect(test.get).not.toHaveBeenCalled();
  expect(test.presignGet).not.toHaveBeenCalled();
  expect(
    (
      await request(test.app)
        .get('/api/v1/observations')
        .set('Authorization', `Bearer ${test.secret}`)
    ).status,
  ).toBe(404);
});

test('returns only owner fields, with no storage keys or secret digest, and accepts equivalent hexadecimal casing', async () => {
  const test = await setup();
  const response = await request(test.app)
    .get(`/api/v1/observations/${test.observationId}`)
    .set('Authorization', `Bearer ${test.secret.toUpperCase()}`);
  expect(response.status).toBe(200);
  expect(response.headers['cache-control']).toBe('no-store');
  expect(response.body).toMatchObject({
    observation_id: test.observationId,
    client_submission_id: test.clientSubmissionId,
    category_name: 'Human observation',
    status: 'accepted',
    captured_at: '2026-12-07T12:00:00.000Z',
    photos: [{ position: 0 }],
  });
  for (const value of [test.secret, test.digest, test.record.photos[0]!.objectKey])
    expect(JSON.stringify(response.body)).not.toContain(value);
  expect(test.presignGet).not.toHaveBeenCalled();
});

test('rechecks report and object ownership for a bounded 60-second private photo URL', async () => {
  const test = await setup();
  const response = await request(test.app)
    .get(`/api/v1/observations/${test.observationId}/photos/0`)
    .set('Authorization', `Bearer ${test.secret}`);
  expect(response.status).toBe(200);
  expect(response.body).toEqual({
    url: `https://private.s3.us-east-2.amazonaws.com/${test.record.photos[0]!.objectKey}?seconds=60&signature=synthetic`,
    expires_at: '2026-12-07T13:01:00.000Z',
  });
  expect(test.presignGet).toHaveBeenCalledWith(test.record.photos[0]!.objectKey, 60);
  test.record.photos[0]!.objectKey = randomUUID();
  const missing = await request(test.app)
    .get(`/api/v1/observations/${test.observationId}/photos/0`)
    .set('Authorization', `Bearer ${test.secret}`);
  expect(missing.status).toBe(404);
  expect(test.presignGet).toHaveBeenCalledTimes(1);
});

test('redacts dependency failures without logging report or credential data', async () => {
  const test = await setup();
  test.find.mockRejectedValue(new Error(`private ${test.secret} ${test.record.note}`));
  const logs = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const response = await request(test.app)
      .get(`/api/v1/observations/${test.observationId}`)
      .set('Authorization', `Bearer ${test.secret}`);
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('REPORT_UNAVAILABLE');
    expect(JSON.stringify(response.body)).not.toContain(test.secret);
    expect(logs).not.toHaveBeenCalled();
  } finally {
    logs.mockRestore();
  }
});
