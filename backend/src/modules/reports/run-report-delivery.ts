import { describeDispatch, dispatchDue } from './notification-delivery.js';
import { createNotificationRepository } from './notifications.repo.js';
import { createSesEmailAdapter, sesEmailConfig } from './ses-email.js';
import { createS3PhotoStore, s3PhotoConfig } from './s3-photo-store.js';

/** Small batches bound each queue invocation; leases cover an interrupted send. */
const DELIVERY_LIMIT = 10;
const PROVIDER_RETRY_SECONDS = 300;

const variables = [
  'AWS_REGION',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
  'REPORT_EMAIL_FROM',
  'S3_BUCKET',
] as const;

/** Processes one report's due notifications and tells the queue when to wake it again. */
export async function runReportDelivery(
  env: Record<string, unknown>,
  connectionString: () => string,
  observationId: string,
  signal: AbortSignal,
): Promise<{ log: string; retryAfterSeconds?: number }> {
  const strings = Object.fromEntries(
    variables.map((name) => [name, typeof env[name] === 'string' ? env[name] : undefined]),
  );
  let config;
  try {
    config = sesEmailConfig(strings);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    return {
      log: `Report email delivery is not configured (${message.split(': ')[1] ?? 'unknown'}); retry scheduled.`,
      retryAfterSeconds: PROVIDER_RETRY_SECONDS,
    };
  }
  let photos;
  try {
    photos = createS3PhotoStore(s3PhotoConfig(strings));
  } catch {
    return {
      log: 'Report email delivery is not configured (S3_BUCKET); retry scheduled.',
      retryAfterSeconds: PROVIDER_RETRY_SECONDS,
    };
  }
  const repository = createNotificationRepository(connectionString, observationId);
  const summary = await dispatchDue(
    repository,
    createSesEmailAdapter(config, photos, signal),
    DELIVERY_LIMIT,
    signal,
  );
  return {
    log: describeDispatch(summary),
    retryAfterSeconds:
      summary.stopped === 'unavailable'
        ? PROVIDER_RETRY_SECONDS
        : await repository.retryDelaySeconds(),
  };
}
