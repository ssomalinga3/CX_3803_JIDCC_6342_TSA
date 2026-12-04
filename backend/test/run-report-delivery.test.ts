import { runReportDelivery } from '../src/modules/reports/run-report-delivery.js';

const neverConnect = () => {
  throw new Error('The database must not be used when delivery is not configured');
};

describe('report email delivery configuration', () => {
  it('stays off and touches nothing until the sender is configured', async () => {
    await expect(
      runReportDelivery(
        {
          AWS_REGION: 'us-east-2',
          AWS_ACCESS_KEY_ID: 'TESTACCESSKEY',
          AWS_SECRET_ACCESS_KEY: 'secret-value',
          HYPERDRIVE: { connectionString: 'postgres://ignored' },
        },
        neverConnect,
      ),
    ).resolves.toBe('Report email delivery is not configured (REPORT_EMAIL_FROM); skipped.');
  });

  it('ignores non-string bindings and never echoes secret values', async () => {
    const line = await runReportDelivery(
      { AWS_REGION: 42, AWS_SECRET_ACCESS_KEY: 'secret-value', REPORT_EMAIL_FROM: 'bad' },
      neverConnect,
    );
    expect(line).toBe(
      'Report email delivery is not configured (AWS_REGION, AWS_ACCESS_KEY_ID, REPORT_EMAIL_FROM); skipped.',
    );
    expect(line).not.toContain('secret-value');
  });

  it('leaves the outbox untouched when photo storage is missing', async () => {
    await expect(
      runReportDelivery(
        {
          AWS_REGION: 'us-east-2',
          AWS_ACCESS_KEY_ID: 'TESTACCESSKEY',
          AWS_SECRET_ACCESS_KEY: 'secret-value',
          REPORT_EMAIL_FROM: 'reports@example.test',
        },
        neverConnect,
      ),
    ).resolves.toBe('Report email delivery is not configured (S3_BUCKET); skipped.');
  });

  it('reports a failed run without leaking database errors', async () => {
    const line = await runReportDelivery(
      {
        AWS_REGION: 'us-east-2',
        AWS_ACCESS_KEY_ID: 'TESTACCESSKEY',
        AWS_SECRET_ACCESS_KEY: 'secret-value',
        REPORT_EMAIL_FROM: 'reports@example.test',
        S3_BUCKET: 'test-bucket',
      },
      () => {
        throw new Error('postgres://user:password@host/db unreachable');
      },
    );
    expect(line).toBe(
      'Report email dispatch could not complete; see delivery states before retrying.',
    );
  });
});
