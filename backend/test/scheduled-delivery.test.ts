import { runScheduledDelivery } from '../src/modules/reports/scheduled-delivery.js';

const neverConnect = () => {
  throw new Error('The database must not be used when delivery is not configured');
};

describe('scheduled report email delivery', () => {
  it('stays off and touches nothing until the sender is configured', async () => {
    await expect(
      runScheduledDelivery(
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
    const line = await runScheduledDelivery(
      { AWS_REGION: 42, AWS_SECRET_ACCESS_KEY: 'secret-value', REPORT_EMAIL_FROM: 'bad' },
      neverConnect,
    );
    expect(line).toBe(
      'Report email delivery is not configured (AWS_REGION, AWS_ACCESS_KEY_ID, REPORT_EMAIL_FROM); skipped.',
    );
    expect(line).not.toContain('secret-value');
  });

  it('reports a failed run without leaking database errors', async () => {
    const line = await runScheduledDelivery(
      {
        AWS_REGION: 'us-east-2',
        AWS_ACCESS_KEY_ID: 'TESTACCESSKEY',
        AWS_SECRET_ACCESS_KEY: 'secret-value',
        REPORT_EMAIL_FROM: 'reports@example.test',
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
