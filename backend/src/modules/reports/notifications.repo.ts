import { randomUUID } from 'node:crypto';
import { and, eq, lt, sql } from 'drizzle-orm';
import { withDatabase } from '../../db/client.js';
import { observation, reportNotification } from '../../db/schema.js';
import type { NotificationRepository, NotificationWork } from './notification-delivery.js';

type ClaimedNotification = Omit<NotificationWork, 'acceptedAt' | 'capturedAt'> & {
  acceptedAt: string;
  capturedAt: string;
};

export function createNotificationRepository(
  connectionString: () => string,
  observationId?: string,
): NotificationRepository & { retryDelaySeconds(): Promise<number | undefined> } {
  const scope = observationId ? eq(reportNotification.observationId, observationId) : undefined;
  return {
    async claim() {
      return withDatabase(connectionString(), (db) =>
        db.transaction(async (tx) => {
          // A crashed sender may have reached SES. Never reclaim its expired lease.
          await tx
            .update(reportNotification)
            .set({ state: 'uncertain' })
            .where(
              and(
                scope,
                eq(reportNotification.state, 'sending'),
                lt(reportNotification.leaseExpiresAt, sql`clock_timestamp()`),
              ),
            );
          const attemptId = randomUUID();
          const result = await tx.execute(sql`
          WITH candidate AS (
            SELECT n.notification_id FROM report_notification n
            JOIN observation o ON o.observation_id = n.observation_id
            WHERE n.state = 'pending' AND n.next_attempt_at <= clock_timestamp()
              AND o.delivery_mode = 'custom' AND n.recipient = ANY(o.recipients)
              ${observationId ? sql`AND n.observation_id = ${observationId}::uuid` : sql.empty()}
            ORDER BY n.created_at, n.notification_id
            FOR UPDATE OF n SKIP LOCKED LIMIT 1
          )
          UPDATE report_notification n SET state = 'sending', attempts = attempts + 1,
            attempt_id = ${attemptId}::uuid,
            lease_expires_at = clock_timestamp() + interval '5 minutes'
          FROM candidate c, observation o
          WHERE n.notification_id = c.notification_id AND o.observation_id = n.observation_id
          RETURNING n.notification_id AS "notificationId", n.observation_id AS "observationId",
            n.attempt_id AS "attemptId", n.recipient, n.attempts,
            o.category_id AS "categoryId", o.note, o.accepted_at AS "acceptedAt",
            o.captured_at AS "capturedAt",
            CASE WHEN o.location IS NULL THEN json_build_object('reason', o.location_unavailable_reason)
              ELSE json_build_object('latitude', ST_Y(o.location), 'longitude', ST_X(o.location))
            END AS location,
            ARRAY(SELECT i.object_key FROM observation_image i
              WHERE i.observation_id = n.observation_id ORDER BY i.position) AS "photoKeys"
        `);
          const row = result.rows[0] as ClaimedNotification | undefined;
          if (!row) return undefined;
          // Raw execute results bypass Drizzle column mapping, so timestamps arrive as text.
          // Throwing here rolls the claim back and leaves the notification pending.
          const acceptedAt = new Date(row.acceptedAt);
          const capturedAt = new Date(row.capturedAt);
          if (Number.isNaN(acceptedAt.getTime()) || Number.isNaN(capturedAt.getTime()))
            throw new Error('Invalid notification timestamp');
          return { ...row, attempts: Number(row.attempts), acceptedAt, capturedAt };
        }),
      );
    },
    async retryDelaySeconds() {
      return withDatabase(connectionString(), async (db) => {
        const [row] = await db
          .select({
            seconds: sql<number | null>`ceil(extract(epoch from (
              min(case when ${reportNotification.state} = 'pending'
                then ${reportNotification.nextAttemptAt}
                else ${reportNotification.leaseExpiresAt}
              end) - clock_timestamp()
            )))::int`,
          })
          .from(reportNotification)
          .innerJoin(observation, eq(reportNotification.observationId, observation.observationId))
          .where(
            and(
              scope,
              sql`${reportNotification.state} in ('pending', 'sending')`,
              eq(observation.deliveryMode, 'custom'),
              sql`${reportNotification.recipient} = any(${observation.recipients})`,
            ),
          );
        return row?.seconds == null ? undefined : Math.max(1, row.seconds);
      });
    },
    async complete(work, outcome) {
      const released = outcome === 'unavailable';
      const retry = outcome === 'retry' && work.attempts < 5;
      const delaySeconds = released ? 300 : Math.min(3600, 30 * 2 ** work.attempts);
      await withDatabase(connectionString(), async (db) => {
        await db
          .update(reportNotification)
          .set({
            state: released || retry ? 'pending' : outcome === 'retry' ? 'failed' : outcome,
            // An unavailable provider did not accept the message, so it does not count as an attempt.
            ...(released ? { attempts: sql`${reportNotification.attempts} - 1` } : {}),
            nextAttemptAt: sql`clock_timestamp() + (${delaySeconds} * interval '1 second')`,
            deliveredAt: outcome === 'delivered' ? sql`clock_timestamp()` : null,
            leaseExpiresAt: null,
          })
          .where(
            and(
              eq(reportNotification.notificationId, work.notificationId),
              eq(reportNotification.attemptId, work.attemptId),
              eq(reportNotification.state, 'sending'),
            ),
          );
      });
    },
  };
}
