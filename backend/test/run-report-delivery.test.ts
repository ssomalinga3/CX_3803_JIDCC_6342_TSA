import { randomUUID } from 'node:crypto';
import { jest } from '@jest/globals';
import { consumeReportEmail } from '../src/modules/reports/report-email-queue.js';
import { runReportDelivery } from '../src/modules/reports/run-report-delivery.js';

const emailBindings = {
  AWS_REGION: 'us-east-2',
  AWS_ACCESS_KEY_ID: 'TESTACCESSKEY',
  AWS_SECRET_ACCESS_KEY: 'secret-value',
  REPORT_EMAIL_FROM: 'reports@example.test',
  S3_BUCKET: 'test-bucket',
};

describe('report email delivery configuration', () => {
  it.each([
    [{ REPORT_EMAIL_FROM: undefined }, 'REPORT_EMAIL_FROM'],
    [
      { AWS_REGION: 42, AWS_ACCESS_KEY_ID: undefined, REPORT_EMAIL_FROM: 'bad' },
      'AWS_REGION, AWS_ACCESS_KEY_ID, REPORT_EMAIL_FROM',
    ],
    [{ S3_BUCKET: undefined }, 'S3_BUCKET'],
  ])('backs off when email delivery is missing configuration', async (change, names) => {
    const connect = jest.fn(() => {
      throw new Error('The notification database must not be used here');
    });
    const result = await runReportDelivery(
      { ...emailBindings, ...change },
      connect,
      randomUUID(),
      new AbortController().signal,
    );
    expect(result).toEqual({
      log: `Report email delivery is not configured (${names}); retry scheduled.`,
      retryAfterSeconds: 300,
    });
    expect(connect).not.toHaveBeenCalled();
  });
});

describe('report email queue acknowledgements', () => {
  function message<T>(body: T) {
    return { body, ack: jest.fn(), retry: jest.fn() };
  }

  it('acknowledges completed work, rolled-back attempts, and malformed jobs', async () => {
    const invalid = message({ uploadAttemptId: 'not-a-uuid', note: 'private data' });
    const rolledBack = message({ uploadAttemptId: randomUUID() });
    const completed = message({ uploadAttemptId: randomUUID() });
    const deliver = jest
      .fn<(id: string) => Promise<{ log: string } | undefined>>()
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ log: 'Report email dispatch: delivered=1 (stopped: empty)' });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    try {
      await consumeReportEmail([invalid, rolledBack, completed], deliver);
      expect(deliver.mock.calls).toEqual([
        [rolledBack.body.uploadAttemptId],
        [completed.body.uploadAttemptId],
      ]);
      for (const job of [invalid, rolledBack, completed]) {
        expect(job.ack).toHaveBeenCalledTimes(1);
        expect(job.retry).not.toHaveBeenCalled();
      }
      expect(warn).toHaveBeenCalledWith('Invalid report email queue message discarded.');
      expect(log).toHaveBeenCalledWith('Report email dispatch: delivered=1 (stopped: empty)');
    } finally {
      warn.mockRestore();
      log.mockRestore();
    }
  });

  it('reschedules outstanding work at the database delay and retries a database outage safely', async () => {
    const pending = message({ uploadAttemptId: randomUUID() });
    const failed = message({ uploadAttemptId: randomUUID() });
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const signal = new AbortController().signal;
      await consumeReportEmail([pending], async () => ({ log: 'pending', retryAfterSeconds: 37 }));
      await consumeReportEmail([failed], (id) =>
        runReportDelivery(
          emailBindings,
          () => {
            throw new Error('postgres://user:password@host/db unreachable');
          },
          id,
          signal,
        ),
      );
      expect(pending.retry).toHaveBeenCalledWith({ delaySeconds: 37 });
      expect(failed.retry).toHaveBeenCalledWith({ delaySeconds: 60 });
      expect(pending.ack).not.toHaveBeenCalled();
      expect(failed.ack).not.toHaveBeenCalled();
      expect(warn.mock.calls).toEqual([
        ['Report email dispatch could not complete; retry scheduled.'],
      ]);
    } finally {
      warn.mockRestore();
      log.mockRestore();
    }
  });
});
