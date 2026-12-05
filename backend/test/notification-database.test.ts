import { randomUUID } from 'node:crypto';
import { eq, inArray, sql } from 'drizzle-orm';
import { localDatabaseUrl } from '../scripts/local-config.mjs';
import { withDatabase } from '../src/db/client.js';
import { observation, observationImage, reportNotification } from '../src/db/schema.js';
import { createNotificationRepository } from '../src/modules/reports/notifications.repo.js';

const integration = process.env.GIS_INTEGRATION === '1' ? describe : describe.skip;
integration('durable notification claims', () => {
  const url = localDatabaseUrl();
  const repository = createNotificationRepository(() => url);
  const ids: string[] = [];
  const capturedAt = new Date('2026-11-29T17:12:00Z');
  async function seed(mode: 'custom' | 'park' = 'custom') {
    const id = randomUUID();
    ids.push(id);
    return withDatabase(url, async (db) => {
      await db.insert(observation).values({
        observationId: id,
        clientSubmissionId: randomUUID(),
        guestSecretDigest: 'a'.repeat(64),
        payloadDigest: 'b'.repeat(64),
        categoryId: 'test-category',
        capturedAt,
        locationUnavailableReason: 'not_shared',
        deliveryMode: mode,
        recipients: ['test@example.test'],
      });
      const [row] = await db
        .insert(reportNotification)
        .values({ observationId: id, recipient: 'test@example.test' })
        .returning();
      return row!;
    });
  }
  afterAll(async () => {
    if (ids.length)
      await withDatabase(url, (db) =>
        db.delete(observation).where(inArray(observation.observationId, ids)),
      );
  });
  it('claims a row once across concurrent senders and persists provider outcome', async () => {
    const seeded = await seed();
    const claims = await Promise.all([repository.claim(), repository.claim()]);
    const claimed = claims.filter((job) => job?.notificationId === seeded.notificationId);
    expect(claimed).toHaveLength(1);
    // The adapter formats this into the message; a string here failed every send.
    expect(claimed[0]!.acceptedAt).toBeInstanceOf(Date);
    expect(Number.isNaN(claimed[0]!.acceptedAt.getTime())).toBe(false);
    expect(claimed[0]).toMatchObject({ capturedAt, location: { reason: 'not_shared' } });
    await repository.complete(claimed[0]!, 'delivered');
    const [row] = await withDatabase(url, (db) =>
      db
        .select()
        .from(reportNotification)
        .where(eq(reportNotification.notificationId, seeded.notificationId)),
    );
    expect(row).toMatchObject({ state: 'delivered', attempts: 1 });
    expect(row!.deliveredAt).toBeInstanceOf(Date);
  });
  it('releases unavailable-provider work without consuming an attempt', async () => {
    const seeded = await seed();
    let job = await repository.claim();
    while (job && job.notificationId !== seeded.notificationId) {
      await repository.complete(job, 'unavailable');
      job = await repository.claim();
    }
    expect(job?.notificationId).toBe(seeded.notificationId);
    await repository.complete(job!, 'unavailable');
    const [row] = await withDatabase(url, (db) =>
      db
        .select()
        .from(reportNotification)
        .where(eq(reportNotification.notificationId, seeded.notificationId)),
    );
    expect(row).toMatchObject({ state: 'pending', attempts: 0 });
    expect(row!.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
  });
  it('scopes immediate claims to the accepted report and returns only its ordered photo keys', async () => {
    const other = await seed();
    const current = await seed();
    const firstKey = randomUUID();
    const secondKey = randomUUID();
    const latitude = 33.7123456;
    const longitude = -84.4712345;
    await withDatabase(url, (db) =>
      db
        .update(observation)
        .set({
          location: sql`ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)`,
          locationUnavailableReason: null,
        })
        .where(eq(observation.observationId, current.observationId)),
    );
    await withDatabase(url, (db) =>
      db.insert(observationImage).values([
        { observationId: other.observationId, position: 0, objectKey: randomUUID() },
        { observationId: current.observationId, position: 1, objectKey: secondKey },
        { observationId: current.observationId, position: 0, objectKey: firstKey },
      ]),
    );
    const immediate = createNotificationRepository(() => url, current.observationId);
    const claims = await Promise.all([immediate.claim(), immediate.claim()]);
    expect(claims.filter(Boolean)).toEqual([
      expect.objectContaining({
        notificationId: current.notificationId,
        photoKeys: [firstKey, secondKey],
        capturedAt,
        location: { latitude, longitude },
      }),
    ]);
    await immediate.complete(
      claims.find((claim) => claim !== undefined)!,
      'delivered',
    );
    await expect(immediate.claim()).resolves.toBeUndefined();
    const sweep = createNotificationRepository(() => url, other.observationId);
    const next = await sweep.claim();
    expect(next?.notificationId).toBe(other.notificationId);
    await sweep.complete(next!, 'delivered');
  });
  it('returns a delay for pending work and in-flight sends scoped to the queued report', async () => {
    const seeded = await seed();
    const scoped = createNotificationRepository(() => url, seeded.observationId);
    await expect(scoped.retryDelaySeconds()).resolves.toBe(1);
    const work = (await scoped.claim())!;
    const leaseDelay = await scoped.retryDelaySeconds();
    expect(leaseDelay).toBeGreaterThan(0);
    expect(leaseDelay).toBeLessThanOrEqual(300);
    await scoped.complete(work, 'retry');
    await expect(scoped.claim()).resolves.toBeUndefined();
    const retryDelay = await scoped.retryDelaySeconds();
    expect(retryDelay).toBeGreaterThan(0);
    expect(retryDelay).toBeLessThanOrEqual(60);

    const unrelated = await seed();
    await expect(scoped.retryDelaySeconds()).resolves.toBeGreaterThan(1);
    await expect(
      createNotificationRepository(() => url, unrelated.observationId).retryDelaySeconds(),
    ).resolves.toBe(1);
    await withDatabase(url, (db) =>
      db
        .update(reportNotification)
        .set({ nextAttemptAt: new Date(0) })
        .where(eq(reportNotification.notificationId, seeded.notificationId)),
    );
    const retried = (await scoped.claim())!;
    expect(retried.attempts).toBe(2);
    await scoped.complete(retried, 'delivered');
    await expect(scoped.retryDelaySeconds()).resolves.toBeUndefined();
    await expect(scoped.claim()).resolves.toBeUndefined();
  });

  it('holds an expired sender as uncertain without automatically retrying it', async () => {
    const seeded = await seed();
    await withDatabase(url, (db) =>
      db
        .update(reportNotification)
        .set({
          state: 'sending',
          leaseExpiresAt: sql`clock_timestamp() - interval '1 second'`,
          attemptId: randomUUID(),
        })
        .where(eq(reportNotification.notificationId, seeded.notificationId)),
    );
    const scoped = createNotificationRepository(() => url, seeded.observationId);
    await expect(scoped.claim()).resolves.toBeUndefined();
    await expect(scoped.retryDelaySeconds()).resolves.toBeUndefined();
    const [row] = await withDatabase(url, (db) =>
      db
        .select()
        .from(reportNotification)
        .where(eq(reportNotification.notificationId, seeded.notificationId)),
    );
    expect(row!.state).toBe('uncertain');
  });
  it('does not dispatch park-mode rows or custom destinations outside the accepted recipient list', async () => {
    const park = await seed('park');
    const custom = await seed();
    await withDatabase(url, (db) =>
      db
        .update(reportNotification)
        .set({ recipient: 'unlisted@example.test' })
        .where(eq(reportNotification.notificationId, custom.notificationId)),
    );
    const job = await repository.claim();
    expect(job?.notificationId).not.toBe(park.notificationId);
    expect(job?.notificationId).not.toBe(custom.notificationId);
    await expect(
      createNotificationRepository(() => url, custom.observationId).claim(),
    ).resolves.toBeUndefined();
  });
});
