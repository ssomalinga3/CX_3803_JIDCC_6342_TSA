import { createReportSubmissionService } from './submissions.js';
import { createSubmissionsRepository } from './submissions.repo.js';
import { DEVELOPMENT_REPORT_CATEGORIES } from './report-input.js';
import { createS3PhotoStore, s3PhotoConfig } from './s3-photo-store.js';
import { createOwnerReportsRepository } from './owner-reports.repo.js';
import { createOwnerReportsService } from './owner-reports.js';

/** Explicit development opt-in only. Production has no implicit catalog, routing or writes. */
export function developmentReporting(
  bindings: Record<string, unknown>,
  connectionString: () => string,
  enqueueEmail: (uploadAttemptId: string) => Promise<void>,
) {
  if (bindings.REPORTING_MODE !== 'custom-development') return undefined;
  const config = () =>
    s3PhotoConfig(
      Object.fromEntries(
        [
          'AWS_REGION',
          'S3_BUCKET',
          'AWS_ACCESS_KEY_ID',
          'AWS_SECRET_ACCESS_KEY',
          'AWS_SESSION_TOKEN',
        ].map((key) => [
          key,
          typeof bindings[key] === 'string' ? (bindings[key] as string) : undefined,
        ]),
      ),
    );
  // S3/Hyperdrive operations are initialized inside a request, never during Worker startup.
  let store: ReturnType<typeof createS3PhotoStore> | undefined;
  const photos = () => (store ??= createS3PhotoStore(config()));
  const adapter = {
    put: (key: string, photo: Parameters<ReturnType<typeof createS3PhotoStore>['put']>[1]) =>
      photos().put(key, photo),
    get: (key: string) => photos().get(key),
    delete: (key: string) => photos().delete(key),
    presignGet: (key: string, seconds: number) => photos().presignGet(key, seconds),
  };
  const submission = createReportSubmissionService({
    repository: createSubmissionsRepository(connectionString, 120_000, enqueueEmail),
    photos: adapter,
    categories: DEVELOPMENT_REPORT_CATEGORIES,
    development: true,
  });
  return {
    ...submission,
    history: createOwnerReportsService(
      createOwnerReportsRepository(connectionString),
      adapter,
      DEVELOPMENT_REPORT_CATEGORIES,
    ),
  };
}
