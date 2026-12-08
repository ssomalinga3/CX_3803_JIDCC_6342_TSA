import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { withDatabase } from '../../db/client.js';
import { observation, observationImage, reportNotification } from '../../db/schema.js';
import type { CustomReportMetadata, ReportNotificationState } from './report-contract.js';

export function createOwnerReportsRepository(connectionString: () => string) {
  return {
    async find(observationId: string, secretDigest: string) {
      return withDatabase(connectionString(), async (db) => {
        // Authorize in the database before selecting photo keys or delivery state.
        // An optional account reference never substitutes for guest ownership proof.
        const [report] = await db
          .select({
            observationId: observation.observationId,
            clientSubmissionId: observation.clientSubmissionId,
            categoryId: observation.categoryId,
            capturedAt: observation.capturedAt,
            acceptedAt: observation.acceptedAt,
            note: observation.note,
            location: sql<
              CustomReportMetadata['location']
            >`ST_AsGeoJSON(${observation.location})::json`,
            locationReason: observation.locationUnavailableReason,
            recipients: observation.recipients,
          })
          .from(observation)
          .where(
            and(
              eq(observation.observationId, observationId),
              eq(observation.guestSecretDigest, secretDigest),
              isNull(observation.accountId),
            ),
          );
        if (!report) return undefined;
        const photos = await db
          .select({ position: observationImage.position, objectKey: observationImage.objectKey })
          .from(observationImage)
          .where(eq(observationImage.observationId, report.observationId))
          .orderBy(asc(observationImage.position));
        const notifications = await db
          .select({ recipient: reportNotification.recipient, state: reportNotification.state })
          .from(reportNotification)
          .where(eq(reportNotification.observationId, report.observationId))
          .orderBy(asc(reportNotification.recipient));
        return {
          ...report,
          photos,
          notifications: notifications as { recipient: string; state: ReportNotificationState }[],
        };
      });
    },
  };
}

export type OwnerReportsRepository = ReturnType<typeof createOwnerReportsRepository>;
