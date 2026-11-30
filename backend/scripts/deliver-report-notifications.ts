import { localDatabaseUrl } from './local-config.mjs';
import { createNotificationRepository } from '../src/modules/reports/notifications.repo.js';
import { deliverNext } from '../src/modules/reports/notification-delivery.js';
import { createSesEmailAdapter, sesEmailConfig } from '../src/modules/reports/ses-email.js';

// Explicit operator invocation. Credentials stay in backend-only environment configuration.
if (process.argv.slice(2).join(' ') !== '--send') {
  console.log(
    'Use reports:deliver --send with approved SES API configuration to dispatch pending notifications.',
  );
} else {
  try {
    const adapter = createSesEmailAdapter(sesEmailConfig(process.env));
    const repository = createNotificationRepository(localDatabaseUrl);
    for (let index = 0; index < 20; index += 1) {
      const outcome = await deliverNext(repository, adapter);
      console.log(`Notification result: ${outcome}`);
      if (outcome === 'empty') break;
      if (outcome === 'unavailable') {
        console.error(
          'SES refused the sender before accepting a message. Check the backend-only AWS configuration and SES identity.',
        );
        process.exitCode = 1;
        break;
      }
    }
  } catch (error) {
    // Configuration errors name variables only; other errors may carry private details.
    const message = error instanceof Error ? error.message : '';
    console.error(
      message.startsWith('SES_EMAIL_CONFIG_REQUIRED')
        ? `Set valid backend-only email configuration: ${message.split(': ')[1]}.`
        : 'Notification dispatch could not complete. Inspect durable delivery states before retrying.',
    );
    process.exitCode = 1;
  }
}
