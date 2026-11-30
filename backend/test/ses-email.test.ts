import { mock } from 'node:test';
import type { NotificationWork } from '../src/modules/reports/notification-delivery.js';
import { renderReportEmail } from '../src/modules/reports/report-email.js';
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
  acceptedAt: new Date('2026-11-30T20:04:00Z'),
  attempts: 1,
};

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
    await expect(createSesEmailAdapter(config).send(work)).resolves.toBe('delivered');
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
    await expect(createSesEmailAdapter(config).send(work)).resolves.toBe(outcome);
    expect(calls).toHaveLength(1);
  });

  it('fails one rejected recipient but stops the run for an unverified sender', async () => {
    fakeSes(() =>
      sesError(400, 'MessageRejected', 'Email address is not verified: private@example.test'),
    );
    await expect(createSesEmailAdapter(config).send(work)).resolves.toBe('failed');
    mock.restoreAll();
    fakeSes(() =>
      sesError(400, 'MessageRejected', 'Email address is not verified: REPORTS@example.test'),
    );
    await expect(createSesEmailAdapter(config).send(work)).resolves.toBe('unavailable');
  });

  it('holds lost responses for reconciliation', async () => {
    fakeSes(() => {
      throw new TypeError('fetch failed');
    });
    await expect(createSesEmailAdapter(config).send(work)).resolves.toBe('uncertain');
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
