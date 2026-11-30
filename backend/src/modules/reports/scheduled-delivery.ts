import { describeDispatch, dispatchDue } from './notification-delivery.js';
import { createNotificationRepository } from './notifications.repo.js';
import { createSesEmailAdapter, sesEmailConfig } from './ses-email.js';

/** Small batches keep each scheduled run well inside Worker limits; leases cover a crash. */
export const SCHEDULED_DELIVERY_LIMIT = 10;

const variables = [
  'AWS_REGION',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
  'REPORT_EMAIL_FROM',
] as const;

/**
 * Runs one scheduled dispatch and returns a log line. Delivery is off until
 * `REPORT_EMAIL_FROM` and the AWS credentials are configured, so deleting that
 * secret disables sending without a redeploy.
 */
export async function runScheduledDelivery(
  env: Record<string, unknown>,
  connectionString: () => string,
  limit = SCHEDULED_DELIVERY_LIMIT,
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
  try {
    const summary = await dispatchDue(
      createNotificationRepository(connectionString),
      createSesEmailAdapter(config),
      limit,
    );
    return describeDispatch(summary);
  } catch {
    // Database errors may carry connection details; claimed work is covered by its lease.
    return 'Report email dispatch could not complete; see delivery states before retrying.';
  }
}
