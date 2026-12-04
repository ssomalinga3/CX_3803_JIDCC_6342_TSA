import { localDatabaseUrl } from './local-config.mjs';
import { createNotificationRepository } from '../src/modules/reports/notifications.repo.js';
import { describeDispatch, dispatchDue } from '../src/modules/reports/notification-delivery.js';
import { createSesEmailAdapter, sesEmailConfig } from '../src/modules/reports/ses-email.js';
import { createS3PhotoStore, s3PhotoConfig } from '../src/modules/reports/s3-photo-store.js';

// Explicit operator invocation. Credentials stay in backend-only environment configuration.
if (process.argv.slice(2).join(' ') !== '--send') {
  console.log(
    'Use reports:deliver --send with approved SES API configuration to dispatch pending notifications.',
  );
} else {
  try {
    const config = sesEmailConfig(process.env);
    const adapter = createSesEmailAdapter(config, createS3PhotoStore(s3PhotoConfig(process.env)));
    const repository = createNotificationRepository(localDatabaseUrl);
    const summary = await dispatchDue(repository, adapter, 20);
    console.log(describeDispatch(summary));
    if (summary.stopped === 'unavailable') {
      console.error(
        'SES refused the sender before accepting a message. Check the backend-only AWS configuration and SES identity.',
      );
      process.exitCode = 1;
    }
  } catch (error) {
    // Configuration errors name variables only; other errors may carry private details.
    const message = error instanceof Error ? error.message : '';
    console.error(
      message.startsWith('SES_EMAIL_CONFIG_REQUIRED')
        ? `Set valid backend-only email configuration: ${message.split(': ')[1]}.`
        : message === 'S3_PHOTO_CONFIG_REQUIRED'
          ? 'Set a valid backend-only S3_BUCKET for report photo attachments.'
          : 'Notification dispatch could not complete. Inspect durable delivery states before retrying.',
    );
    process.exitCode = 1;
  }
}
