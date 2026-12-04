import { describeDispatch, dispatchDue } from './notification-delivery.js';
import { createNotificationRepository } from './notifications.repo.js';
import { createSesEmailAdapter, sesEmailConfig } from './ses-email.js';
import { createS3PhotoStore, s3PhotoConfig } from './s3-photo-store.js';

/** Small batches keep each scheduled run well inside Worker limits; leases cover a crash. */
const DELIVERY_LIMIT = 10;

const variables = [
  'AWS_REGION',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
  'REPORT_EMAIL_FROM',
  'S3_BUCKET',
] as const;

/** Runs one outbox dispatch and returns a log line containing only outcome counts. */
export async function runReportDelivery(
  env: Record<string, unknown>,
  connectionString: () => string,
  { observationId, signal }: { observationId?: string; signal?: AbortSignal } = {},
): Promise<string> {
  const strings = Object.fromEntries(
    variables.map((name) => [name, typeof env[name] === 'string' ? env[name] : undefined]),
  );
  let config;
  try {
    config = sesEmailConfig(strings);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    return `Report email delivery is not configured (${message.split(': ')[1] ?? 'unknown'}); skipped.`;
  }
  let photos;
  try {
    photos = createS3PhotoStore(s3PhotoConfig(strings));
  } catch {
    return 'Report email delivery is not configured (S3_BUCKET); skipped.';
  }
  try {
    const summary = await dispatchDue(
      createNotificationRepository(connectionString, observationId),
      createSesEmailAdapter(config, photos, signal),
      DELIVERY_LIMIT,
      signal,
    );
    return describeDispatch(summary);
  } catch {
    // Database errors may carry connection details; claimed work is covered by its lease.
    return 'Report email dispatch could not complete; see delivery states before retrying.';
  }
}
