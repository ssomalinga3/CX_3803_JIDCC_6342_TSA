import { createHash } from 'node:crypto';
import { createPhotoService, PHOTO_KEY, type PrivatePhotoStore } from './photo-storage.js';
import { ReportError } from './report-input.js';
import type { OwnerReportsRepository } from './owner-reports.repo.js';
import type { OwnedReportDetail, ReportPhotoDownload } from './report-contract.js';
import type { ReportCategory } from './submissions.js';

export function createOwnerReportsService(
  repository: OwnerReportsRepository,
  photos: PrivatePhotoStore,
  categories: readonly ReportCategory[],
  now: () => number = Date.now,
) {
  async function owned(id: string, secret: string) {
    if (!/^[0-9a-f]{64}$/i.test(secret)) throw new ReportError('UNAUTHORIZED', 401);
    if (!PHOTO_KEY.test(id)) throw new ReportError('NOT_FOUND', 404);
    const digest = createHash('sha256').update(Buffer.from(secret, 'hex')).digest('hex');
    const report = await repository.find(id, digest);
    // Missing IDs, other guests and purported staff have the same response.
    if (!report) throw new ReportError('NOT_FOUND', 404);
    return report;
  }
  return {
    async detail(id: string, secret: string): Promise<OwnedReportDetail> {
      const report = await owned(id, secret);
      return {
        observation_id: report.observationId,
        client_submission_id: report.clientSubmissionId,
        status: 'accepted',
        category_id: report.categoryId,
        category_name:
          categories.find((c) => c.category_id === report.categoryId)?.name ?? report.categoryId,
        captured_at: report.capturedAt.toISOString(),
        accepted_at: report.acceptedAt.toISOString(),
        note: report.note,
        location: report.location,
        location_unavailable_reason:
          report.locationReason as OwnedReportDetail['location_unavailable_reason'],
        recipients: report.recipients,
        notifications: report.notifications,
        photos: report.photos.map(({ position }) => ({ position })),
      };
    },
    async photo(id: string, position: number, secret: string): Promise<ReportPhotoDownload> {
      if (!Number.isInteger(position) || position < 0 || position > 2)
        throw new ReportError('NOT_FOUND', 404);
      const report = await owned(id, secret);
      const photo = report.photos.find((item) => item.position === position);
      if (!photo) throw new ReportError('NOT_FOUND', 404);
      const lifetime = 60;
      const issuedAt = now();
      const url = await createPhotoService(photos).issueDownload(
        { submissionId: report.clientSubmissionId, guestSecret: secret.toLowerCase() },
        photo.objectKey,
        lifetime,
      );
      return { url, expires_at: new Date(issuedAt + lifetime * 1000).toISOString() };
    },
  };
}

export type OwnerReportsService = ReturnType<typeof createOwnerReportsService>;
