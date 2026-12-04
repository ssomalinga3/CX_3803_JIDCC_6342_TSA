import { SendEmailCommand, SESv2Client, type Attachment } from '@aws-sdk/client-sesv2';
import { FetchHttpHandler } from '@smithy/fetch-http-handler';
import type { DeliveryOutcome, EmailAdapter } from './notification-delivery.js';
import { renderReportEmail, reportPhotoContentId } from './report-email.js';
import { PHOTO_LIMITS } from './photo-errors.js';
import type { S3PhotoStore } from './s3-photo-store.js';

export type SesEmailConfig = {
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  sender: string;
};

/**
 * Server-only explicit configuration; never fall back to shared machine credentials.
 * The error names missing or invalid variables only, never their values.
 */
export function sesEmailConfig(env: Record<string, string | undefined>): SesEmailConfig {
  const {
    AWS_REGION: region,
    AWS_ACCESS_KEY_ID: accessKeyId,
    AWS_SECRET_ACCESS_KEY: secretAccessKey,
    AWS_SESSION_TOKEN: sessionToken,
    REPORT_EMAIL_FROM: sender,
  } = env;
  const invalid = [
    !region || !/^[a-z]{2}(?:-[a-z]+)+-\d+$/.test(region) ? 'AWS_REGION' : '',
    accessKeyId ? '' : 'AWS_ACCESS_KEY_ID',
    secretAccessKey ? '' : 'AWS_SECRET_ACCESS_KEY',
    !sender || !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(sender) ? 'REPORT_EMAIL_FROM' : '',
  ].filter(Boolean);
  if (invalid.length) throw new Error(`SES_EMAIL_CONFIG_REQUIRED: ${invalid.join(', ')}`);
  return {
    region: region!,
    accessKeyId: accessKeyId!,
    secretAccessKey: secretAccessKey!,
    sender: sender!,
    ...(sessionToken ? { sessionToken } : {}),
  };
}

export function createSesEmailClient(config: SesEmailConfig): SESv2Client {
  return new SESv2Client({
    region: config.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      ...(config.sessionToken ? { sessionToken: config.sessionToken } : {}),
    },
    // Fetch works in Node and Workers. A lost response must surface as `uncertain`.
    requestHandler: new FetchHttpHandler({ requestTimeout: 30_000 }),
    // The durable outbox owns retries; hidden SDK retries could send a message twice.
    maxAttempts: 1,
    // View the existing bytes without copying them before base64 encoding.
    base64Encoder: (bytes) =>
      Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64'),
    logger: { debug() {}, info() {}, warn() {}, error() {} },
  });
}

const RETRY = new Set([
  'TooManyRequestsException',
  'LimitExceededException',
  'ThrottlingException',
]);
/** Refused before SES accepted any message: credentials, permissions or account state. */
const UNAVAILABLE = new Set([
  'AccessDeniedException',
  'AccountSuspendedException',
  'CredentialsProviderError',
  'ExpiredTokenException',
  'InvalidClientTokenId',
  'InvalidSignatureException',
  'MailFromDomainNotVerifiedException',
  'MissingAuthenticationTokenException',
  'NotFoundException',
  'SendingPausedException',
  'SignatureDoesNotMatch',
  'UnrecognizedClientException',
]);

/** Maps an SES API v2 error to an outbox outcome. Error messages are never logged. */
export function sesOutcome(error: unknown, sender: string): DeliveryOutcome {
  const details: {
    name?: unknown;
    message?: unknown;
    $fault?: unknown;
    $metadata?: { httpStatusCode?: unknown };
  } = error && typeof error === 'object' ? error : {};
  const name = typeof details.name === 'string' ? details.name : '';
  const status = details.$metadata?.httpStatusCode;
  if (RETRY.has(name) || status === 429) return 'retry';
  if (UNAVAILABLE.has(name) || status === 401 || status === 403) return 'unavailable';
  if (name === 'MessageRejected') {
    // An unverified sender rejects every message; never let it fail queued work.
    const message = typeof details.message === 'string' ? details.message.toLowerCase() : '';
    return message.includes(sender.toLowerCase()) ? 'unavailable' : 'failed';
  }
  // A client fault with a response (for example BadRequestException) is permanent for
  // this message. Server faults, timeouts and network errors may have sent it.
  if (details.$fault === 'client' && typeof status === 'number') return 'failed';
  return 'uncertain';
}

export function createSesEmailAdapter(
  config: SesEmailConfig,
  photos: Pick<S3PhotoStore, 'get'>,
  signal?: AbortSignal,
  client: Pick<SESv2Client, 'send'> = createSesEmailClient(config),
): EmailAdapter {
  return {
    async send(work) {
      if (work.photoKeys.length > PHOTO_LIMITS.count) return 'failed';
      const attachments: Attachment[] = [];
      try {
        for (const key of work.photoKeys) {
          signal?.throwIfAborted();
          const photo = await photos.get(key, signal);
          if (!photo) return 'retry';
          const ext = photo.contentType === 'image/png' ? 'png' : 'jpg';
          attachments.push({
            FileName: `report-photo-${attachments.length + 1}.${ext}`,
            ContentType: photo.contentType,
            ContentDisposition: 'INLINE',
            ContentId: reportPhotoContentId(attachments.length),
            ContentTransferEncoding: 'BASE64',
            RawContent: photo.bytes,
          });
        }
        signal?.throwIfAborted();
      } catch {
        // SES has not been called yet, so an attachment read can be retried safely.
        return 'retry';
      }
      const email = renderReportEmail(work, attachments.length);
      try {
        await client.send(
          new SendEmailCommand({
            FromEmailAddress: config.sender,
            Destination: { ToAddresses: [work.recipient] },
            Content: {
              Simple: {
                Subject: { Data: email.subject, Charset: 'UTF-8' },
                // SES builds multipart/alternative from the text and HTML bodies.
                Body: {
                  Text: { Data: email.text, Charset: 'UTF-8' },
                  Html: { Data: email.html, Charset: 'UTF-8' },
                },
                // Lets an operator match a provider-side message to its outbox row.
                Headers: [{ Name: 'X-Cascade-Notification-Id', Value: work.notificationId }],
                ...(attachments.length ? { Attachments: attachments } : {}),
              },
            },
          }),
          { abortSignal: signal },
        );
        return 'delivered';
      } catch (error) {
        return sesOutcome(error, config.sender);
      }
    },
  };
}
