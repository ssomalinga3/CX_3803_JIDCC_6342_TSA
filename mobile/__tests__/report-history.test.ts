import {
  acceptedReportHistory,
  loadOwnedReport,
  loadReportPhoto,
  parseReportHistoryEntry,
  type ReportHistoryEntry,
} from '@/data/report-history';
import { loadReportHistory, rememberReport } from '@/data/report-history-storage';
import { readGuestReportSecret } from '@/data/report-device';

jest.mock('expo-file-system', () =>
  jest.requireActual('./mocks/private-report-storage').mockFileSystem(),
);
jest.mock('expo-secure-store', () =>
  jest.requireActual('./mocks/private-report-storage').mockSecureStore(),
);
jest.mock('expo-crypto', () => jest.requireActual('./mocks/private-report-storage').mockCrypto());
jest.mock('@/data/report-device', () => ({ readGuestReportSecret: jest.fn() }));
const { files } = jest.requireMock('expo-file-system');
const { values, setItemAsync } = jest.requireMock('expo-secure-store');
const first = '616d1c6c-3780-4eb2-a45d-1d6781990a90',
  second = '616d1c6c-3780-4eb2-a45d-1d6781990a91';
const apiUrl = 'https://api.example.test/api/v1';
const entry = (): ReportHistoryEntry => ({
  apiUrl,
  receipt: {
    client_submission_id: first,
    observation_id: second,
    status: 'accepted',
    accepted_at: '2026-12-07T12:01:00.000Z',
  },
  categoryName: 'Environmental observation',
  photoCount: 1,
  report: {
    client_submission_id: first,
    category_id: 'dev-environmental',
    captured_at: '2026-12-07T12:00:00.000Z',
    location: null,
    location_unavailable_reason: 'not_shared',
    delivery_mode: 'custom',
    custom_recipients: ['synthetic@example.test'],
    note: 'Private report note',
  },
});
const remote = () => ({
  observation_id: second,
  client_submission_id: first,
  status: 'accepted',
  category_id: 'dev-environmental',
  category_name: 'Environmental observation',
  captured_at: '2026-12-07T12:00:00.000Z',
  accepted_at: '2026-12-07T12:01:00.000Z',
  note: 'Private report note',
  location: null,
  location_unavailable_reason: 'not_shared',
  recipients: ['synthetic@example.test'],
  notifications: [{ recipient: 'synthetic@example.test', state: 'pending' }],
  photos: [{ position: 0 }],
});
const fetchMock = jest.fn();
const originalFetch = globalThis.fetch;
beforeEach(() => {
  files.clear();
  values.clear();
  jest.clearAllMocks();
  globalThis.fetch = fetchMock;
  fetchMock.mockReset();
  jest.mocked(readGuestReportSecret).mockResolvedValue('a'.repeat(64));
});
afterAll(() => {
  globalThis.fetch = originalFetch;
});

test('encrypts, deduplicates and retains accepted history independently of the active draft', async () => {
  await rememberReport(entry());
  await rememberReport(entry());
  const history = await loadReportHistory(apiUrl);
  expect(history).toEqual([entry()]);
  for (const bytes of files.values()) {
    expect(bytes.toString()).not.toContain('Private report note');
    expect(bytes.toString()).not.toContain('synthetic@example.test');
  }
  expect(await loadReportHistory('https://other.example.test/api/v1')).toEqual([]);
  expect(setItemAsync).toHaveBeenCalledWith('report-history-encryption.v1', expect.any(String), {
    keychainAccessible: 'device',
  });
});

test('supports old receipt-only records and safely enriches them without creating duplicate history', async () => {
  await rememberReport(acceptedReportHistory(apiUrl, entry().receipt));
  await rememberReport(entry());
  expect(await loadReportHistory(apiUrl)).toEqual([entry()]);
  await expect(
    rememberReport({ ...entry(), receipt: { ...entry().receipt, observation_id: first } }),
  ).rejects.toMatchObject({ code: 'HISTORY' });
});

test('recovers the previous authenticated history after a torn replacement and retains data when the key is lost', async () => {
  await rememberReport(entry());
  await rememberReport({
    ...entry(),
    receipt: {
      ...entry().receipt,
      client_submission_id: second,
      observation_id: first,
      accepted_at: '2026-12-07T12:02:00.000Z',
    },
    report: { ...entry().report!, client_submission_id: second },
  });
  const latest = [...files.keys()].find((path: string) => path.endsWith('b.bin'))!;
  files.set(latest, new Uint8Array([1, 2, 3]));
  expect(await loadReportHistory(apiUrl)).toEqual([entry()]);
  values.clear();
  await expect(loadReportHistory(apiUrl)).rejects.toMatchObject({ code: 'HISTORY' });
  await expect(rememberReport(entry())).rejects.toMatchObject({ code: 'HISTORY' });
  expect(files.size).toBeGreaterThan(0);
});

test('rejects history records containing secrets, signed image URLs or invalid metadata', () => {
  expect(() => parseReportHistoryEntry({ ...entry(), secret: 'a'.repeat(64) })).toThrow();
  expect(() =>
    parseReportHistoryEntry({ ...entry(), url: 'https://example.test/signed' }),
  ).toThrow();
  expect(() =>
    parseReportHistoryEntry({
      ...entry(),
      report: { ...entry().report, client_submission_id: second },
    }),
  ).toThrow();
});

test('fetches each saved report with its own original bearer proof and rejects mismatched responses', async () => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(remote())));
  await expect(loadOwnedReport(entry(), new AbortController().signal)).resolves.toMatchObject({
    observation_id: second,
  });
  expect(readGuestReportSecret).toHaveBeenCalledWith(first);
  expect(fetchMock).toHaveBeenCalledWith(
    `${apiUrl}/observations/${second}`,
    expect.objectContaining({
      redirect: 'error',
      headers: { Authorization: `Bearer ${'a'.repeat(64)}`, Accept: 'application/json' },
    }),
  );
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ ...remote(), observation_id: first })));
  await expect(loadOwnedReport(entry(), new AbortController().signal)).rejects.toMatchObject({
    code: 'HISTORY',
  });
});

test('does not create replacement credentials or request photos when ownership is unavailable', async () => {
  jest.mocked(readGuestReportSecret).mockRejectedValue(new Error('missing key'));
  await expect(loadOwnedReport(entry(), new AbortController().signal)).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
});

test('distinguishes unavailable ownership from offline refresh without exposing response text', async () => {
  for (const status of [401, 404]) {
    fetchMock.mockResolvedValue(new Response('private server detail', { status }));
    await expect(loadOwnedReport(entry(), new AbortController().signal)).rejects.toMatchObject({
      code: 'OWNERSHIP',
    });
  }
  fetchMock.mockRejectedValue(new Error('private network detail'));
  await expect(loadOwnedReport(entry(), new AbortController().signal)).rejects.toMatchObject({
    code: 'CONNECTION',
  });
});

test('accepts only bounded HTTPS S3 grants and never writes them to history', async () => {
  const expires_at = new Date(Date.now() + 60_000).toISOString();
  fetchMock.mockResolvedValue(
    new Response(
      JSON.stringify({
        url: 'https://bucket.s3.us-east-2.amazonaws.com/private?signature=synthetic',
        expires_at,
      }),
    ),
  );
  await expect(loadReportPhoto(entry(), 0, new AbortController().signal)).resolves.toMatchObject({
    expires_at,
  });
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ url: 'https://untrusted.example.test/private', expires_at })),
  );
  await expect(loadReportPhoto(entry(), 0, new AbortController().signal)).rejects.toThrow();
  fetchMock.mockResolvedValue(
    new Response(
      JSON.stringify({
        url: 'https://bucket.s3.us-east-2.amazonaws.com/private',
        expires_at: new Date(Date.now() - 1).toISOString(),
      }),
    ),
  );
  await expect(loadReportPhoto(entry(), 0, new AbortController().signal)).rejects.toThrow();
  expect(files.size).toBe(0);
});
