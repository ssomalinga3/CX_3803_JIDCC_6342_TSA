import { mock } from 'node:test';
import { jest } from '@jest/globals';
import type { NotificationWork } from '../src/modules/reports/notification-delivery.js';
import { renderReportEmail } from '../src/modules/reports/report-email.js';
import { preparePhoto } from '../src/modules/reports/photos.js';
import { sampleJpeg, pngWithChunk } from './fixtures/photos.js';
import {
  createSesEmailAdapter,
  sesEmailConfig,
  sesOutcome,
  type SesEmailConfig,
} from '../src/modules/reports/ses-email.js';

// Synthetic SDK credentials only; these tests never read backend/.env or call AWS.
const config: SesEmailConfig = {
  region: 'us-east-2',
  accessKeyId: 'TESTACCESSKEY',
  secretAccessKey: 'test-secret-not-a-real-credential',
  sender: 'reports@example.test',
};
const work: NotificationWork = {
  notificationId: '0f0e0d0c-0b0a-4908-8706-050403020100',
  observationId: '7d4c2f1e-0b9a-4c8d-9e6f-1a2b3c4d5e6f',
  attemptId: 'attempt',
  recipient: 'private@example.test',
  categoryId: 'dev-environmental',
  note: 'Fallen tree <b>near</b> the springhouse & steps',
  capturedAt: new Date('2026-11-29T17:12:00Z'),
  acceptedAt: new Date('2026-11-30T20:04:00Z'),
  location: { latitude: 33.7123456, longitude: -84.4712345 },
  attempts: 1,
  photoKeys: [],
};

const textOnly = () =>
  createSesEmailAdapter(config, {
    async get() {
      throw new Error('A notification without photos does not read from storage');
    },
  });

function fakeSes(respond: () => Response | Promise<Response>) {
  const calls: Request[] = [];
  mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    calls.push(new Request(input, init));
    return respond();
  });
  return calls;
}
function sesError(status: number, type: string, message = 'synthetic') {
  return new Response(JSON.stringify({ message }), {
    status,
    headers: { 'content-type': 'application/json', 'x-amzn-errortype': `${type}:` },
  });
}

describe('SES API v2 notification adapter', () => {
  afterEach(() => mock.restoreAll());

  it('sends one signed request with matching text and HTML parts', async () => {
    const calls = fakeSes(
      () => new Response(JSON.stringify({ MessageId: 'ses-message' }), { status: 200 }),
    );
    await expect(textOnly().send(work)).resolves.toBe('delivered');
    expect(calls).toHaveLength(1);
    const request = calls[0]!;
    expect(request.method).toBe('POST');
    expect(request.url).toBe('https://email.us-east-2.amazonaws.com/v2/email/outbound-emails');
    expect(request.headers.get('authorization')).toMatch(/^AWS4-HMAC-SHA256 Credential=TEST/);
    const body = (await request.json()) as {
      Content: { Simple: { Body: { Html: { Data: string } } } };
    };
    const email = renderReportEmail(work);
    expect(body).toEqual({
      FromEmailAddress: 'reports@example.test',
      Destination: { ToAddresses: ['private@example.test'] },
      Content: {
        Simple: {
          Subject: { Data: email.subject, Charset: 'UTF-8' },
          Body: {
            Text: { Data: email.text, Charset: 'UTF-8' },
            Html: { Data: email.html, Charset: 'UTF-8' },
          },
          Headers: [{ Name: 'X-Cascade-Notification-Id', Value: work.notificationId }],
        },
      },
    });
    expect(body.Content.Simple.Body.Html.Data).toContain('&lt;b&gt;near&lt;/b&gt;');
    expect(body.Content.Simple.Body.Html.Data).toContain(
      'Latitude 33.7123456, longitude -84.4712345',
    );
  });

  it('attaches sanitized photos in report order with matching inline content IDs', async () => {
    const calls = fakeSes(() => Response.json({ MessageId: 'ses-message' }));
    const photos = [
      await preparePhoto(pngWithChunk('tEXt', Buffer.from('GPS\0private-marker'))),
      await preparePhoto(sampleJpeg()),
    ].map((photo) => ({ ...photo, ownerDigest: 'private-owner-digest' }));
    const get = jest.fn(async (key: string) => photos[key === 'first-key' ? 0 : 1]!);
    const adapter = createSesEmailAdapter(config, { get });
    await expect(adapter.send({ ...work, photoKeys: ['first-key', 'second-key'] })).resolves.toBe(
      'delivered',
    );
    expect(get.mock.calls.map(([key]) => key)).toEqual(['first-key', 'second-key']);
    const body = (await calls[0]!.json()) as {
      Destination: { ToAddresses: string[] };
      Content: {
        Simple: {
          Body: Record<'Text' | 'Html', { Data: string }>;
          Attachments: { ContentId: string; RawContent: string }[];
        };
      };
    };
    expect(body.Destination).toEqual({ ToAddresses: [work.recipient] });
    const { Body, Attachments } = body.Content.Simple;
    expect(Attachments).toEqual(
      photos.map((photo, index) => ({
        FileName: index === 0 ? 'report-photo-1.png' : 'report-photo-2.jpg',
        ContentType: photo.contentType,
        ContentDisposition: 'INLINE',
        ContentId: `report-photo-${index + 1}@cascade-springs`,
        ContentTransferEncoding: 'BASE64',
        RawContent: Buffer.from(photo.bytes).toString('base64'),
      })),
    );
    for (const attachment of Attachments)
      expect(Body.Html.Data).toContain(`src="cid:${attachment.ContentId}"`);
    expect(Body.Text.Data).toContain('2 report photos are attached.');
    expect(JSON.stringify(body)).not.toMatch(
      /https?:\/\/|first-key|second-key|private-owner-digest/,
    );
    expect(Buffer.from(Attachments[0]!.RawContent, 'base64').includes('private-marker')).toBe(
      false,
    );
  });

  it('does not send an incomplete message if any attachment is missing or unreadable', async () => {
    const calls = fakeSes(() => Response.json({ MessageId: 'unexpected' }));
    const photo = { ...(await preparePhoto(sampleJpeg())), ownerDigest: 'owner' };
    const get = jest.fn(async () => photo as typeof photo | null);
    const adapter = createSesEmailAdapter(config, { get });
    const job = { ...work, photoKeys: ['present', 'unavailable'] };
    get.mockResolvedValueOnce(photo).mockResolvedValueOnce(null);
    await expect(adapter.send(job)).resolves.toBe('retry');
    get.mockResolvedValueOnce(photo).mockRejectedValueOnce(new Error('private storage error'));
    await expect(adapter.send(job)).resolves.toBe('retry');
    expect(calls).toHaveLength(0);
  });

  it.each([
    [429, 'TooManyRequestsException', 'retry'],
    [400, 'LimitExceededException', 'retry'],
    [403, 'AccessDeniedException', 'unavailable'],
    [400, 'SendingPausedException', 'unavailable'],
    [400, 'MailFromDomainNotVerifiedException', 'unavailable'],
    [400, 'BadRequestException', 'failed'],
    [500, 'InternalFailure', 'uncertain'],
  ] as const)('maps HTTP %i %s to %s without SDK retries', async (status, type, outcome) => {
    const calls = fakeSes(() => sesError(status, type));
    await expect(textOnly().send(work)).resolves.toBe(outcome);
    expect(calls).toHaveLength(1);
  });

  it('fails one rejected recipient but stops the run for an unverified sender', async () => {
    fakeSes(() =>
      sesError(400, 'MessageRejected', 'Email address is not verified: private@example.test'),
    );
    await expect(textOnly().send(work)).resolves.toBe('failed');
    mock.restoreAll();
    fakeSes(() =>
      sesError(400, 'MessageRejected', 'Email address is not verified: REPORTS@example.test'),
    );
    await expect(textOnly().send(work)).resolves.toBe('unavailable');
  });

  it('holds lost responses for reconciliation', async () => {
    fakeSes(() => {
      throw new TypeError('fetch failed');
    });
    await expect(textOnly().send(work)).resolves.toBe('uncertain');
    expect(sesOutcome(undefined, config.sender)).toBe('uncertain');
  });

  it('requires explicit configuration and names only the invalid variables', () => {
    expect(
      sesEmailConfig({
        AWS_REGION: 'us-east-2',
        AWS_ACCESS_KEY_ID: 'TESTACCESSKEY',
        AWS_SECRET_ACCESS_KEY: 'secret-value',
        REPORT_EMAIL_FROM: 'reports@example.test',
      }),
    ).toEqual({
      region: 'us-east-2',
      accessKeyId: 'TESTACCESSKEY',
      secretAccessKey: 'secret-value',
      sender: 'reports@example.test',
    });
    expect(() =>
      sesEmailConfig({
        AWS_REGION: 'not a region',
        AWS_SECRET_ACCESS_KEY: 'secret-value',
        REPORT_EMAIL_FROM: 'Reports <reports@example.test>',
      }),
    ).toThrow(/^SES_EMAIL_CONFIG_REQUIRED: AWS_REGION, AWS_ACCESS_KEY_ID, REPORT_EMAIL_FROM$/);
    try {
      sesEmailConfig({ AWS_SECRET_ACCESS_KEY: 'secret-value' });
    } catch (error) {
      expect(String(error)).not.toContain('secret-value');
    }
  });
});
