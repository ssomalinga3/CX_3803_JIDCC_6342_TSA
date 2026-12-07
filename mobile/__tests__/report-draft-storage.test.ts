import {
  clearReportDraft,
  recoverReportPhotos,
  restoreReportDraft,
  saveReportDraft,
  type SavedReportDraft,
} from '@/data/report-draft-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { ReportDraftProvider, useReportDraft } from '@/hooks/report-draft-context';
import { loadReportOptions, prepareReport, submitReport } from '@/data/reporting';
import { REPORT_RECIPIENTS, selectedReportRecipient } from '@/data/report-recipients';
const { Buffer } = jest.requireActual('node:buffer');

jest.mock('@/data/report-device', () => ({
  createGuestReportIdentity: jest.fn().mockResolvedValue({
    id: '616d1c6c-3780-4eb2-a45d-1d6781990a90',
    secret: '1'.repeat(64),
  }),
  readGuestReportSecret: jest.fn().mockResolvedValue('1'.repeat(64)),
  removeReportPhoto: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@/data/reporting', () => ({
  ...jest.requireActual('@/data/reporting'),
  loadReportOptions: jest.fn(),
  submitReport: jest.fn(),
}));

jest.mock('expo-file-system', () => {
  const { Buffer } = jest.requireActual('node:buffer');
  const files = new Map<string, Uint8Array>();
  class Directory {
    uri: string;
    exists = true;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    create() {}
    delete() {
      for (const key of files.keys()) if (key.startsWith(this.uri)) files.delete(key);
    }
    list() {
      return [...files.keys()]
        .filter(
          (key) => key.startsWith(`${this.uri}/`) && !key.slice(this.uri.length + 1).includes('/'),
        )
        .map((key) => new File(key));
    }
  }
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    get name() {
      return this.uri.slice(this.uri.lastIndexOf('/') + 1);
    }
    get exists() {
      return files.has(this.uri);
    }
    get size() {
      return files.get(this.uri)?.length ?? 0;
    }
    async bytes() {
      if (!this.exists) throw Error();
      return files.get(this.uri)!;
    }
    async base64() {
      return Buffer.from(await this.bytes()).toString('base64');
    }
    write(value: string | Uint8Array, options?: { encoding: 'base64' }) {
      files.set(
        this.uri,
        typeof value === 'string' ? Buffer.from(value, options?.encoding) : Buffer.from(value),
      );
    }
    delete() {
      files.delete(this.uri);
    }
    move(target: File) {
      files.set(target.uri, files.get(this.uri)!);
      this.delete();
    }
  }
  return {
    File,
    Directory,
    Paths: { document: 'file:///documents', cache: 'file:///cache' },
    files,
  };
});
jest.mock('expo-secure-store', () => {
  const values = new Map();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device',
    getItemAsync: jest.fn(async (key) => values.get(key)),
    setItemAsync: jest.fn(async (key, value) => {
      values.set(key, value);
    }),
    values,
  };
});
jest.mock('expo-crypto', () => {
  const { Buffer } = jest.requireActual('node:buffer');
  const crypto = jest.requireActual('node:crypto');
  return {
    randomUUID: () => crypto.randomUUID(),
    AESEncryptionKey: {
      generate: async () => ({ encoded: async () => crypto.randomBytes(32).toString('hex') }),
      import: async (key: string) => Buffer.from(key, 'hex'),
    },
    AESSealedData: { fromCombined: (bytes: Uint8Array) => bytes },
    aesEncryptAsync: async (bytes: Uint8Array, key: Uint8Array) => {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const encrypted = Buffer.concat([
        iv,
        cipher.update(bytes),
        cipher.final(),
        cipher.getAuthTag(),
      ]);
      return { combined: async () => encrypted };
    },
    aesDecryptAsync: async (bytes: Uint8Array, key: Uint8Array) => {
      const cipher = crypto.createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
      cipher.setAuthTag(bytes.subarray(-16));
      return Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]);
    },
  };
});

const { files } = jest.requireMock('expo-file-system');
const { values } = jest.requireMock('expo-secure-store');
const draft = (note = 'private note'): SavedReportDraft => ({
  apiUrl: 'https://api.example.test/api/v1',
  fields: {
    categoryId: '',
    recipients: [],
    note,
    photos: [],
    location: null,
    locationReason: 'not_shared',
  },
  attempted: false,
  retryAt: 0,
});
beforeEach(() => {
  files.clear();
  values.clear();
  jest.clearAllMocks();
  jest.mocked(loadReportOptions).mockResolvedValue({
    development: true,
    delivery_modes: ['custom'],
    categories: [
      { category_id: 'dev-environmental', name: 'Environment', pillar: 'Environmental' },
    ],
  });
});

test('submits the original encrypted photo when the OS evicts its temporary file before retry', async () => {
  const uri = 'file:///cache/report-616d1c6c-3780-4eb2-a45d-1d6781990a90.jpg';
  const input = draft();
  input.fields.categoryId = 'dev-environmental';
  input.fields.recipients = ['private@example.test'];
  input.fields.photos = [
    {
      uri,
      width: 10,
      height: 10,
      size: 11,
      type: 'image/jpeg',
      capturedAt: '2026-11-19T12:00:00Z',
    },
  ];
  const { result } = await renderHook(useReportDraft, { wrapper: ReportDraftProvider });
  await waitFor(() => expect(result.current.restoring).toBe(false));
  files.set(uri, Buffer.from('image bytes'));
  await act(() => result.current.reloadOptions());
  await act(() => result.current.update(input.fields));
  await act(() => result.current.review());
  await saveReportDraft({
    ...input,
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? '',
    identity: result.current.prepared!.metadata.client_submission_id,
    options: result.current.options,
    prepared: result.current.prepared,
    attempted: true,
  });
  files.delete(uri);
  const metadata = result.current.prepared!.metadata;
  jest.mocked(submitReport).mockResolvedValue({
    client_submission_id: metadata.client_submission_id,
    observation_id: '616d1c6c-3780-4eb2-a45d-1d6781990a91',
    status: 'accepted',
    accepted_at: '2026-12-01T12:00:00Z',
  });
  await act(() => result.current.send());
  expect(submitReport).toHaveBeenCalledTimes(1);
  const submitted = jest.mocked(submitReport).mock.calls[0][1];
  expect(submitted.metadata).toEqual(metadata);
  expect(submitted.photos[0].uri).not.toBe(uri);
  expect(files.get(submitted.photos[0].uri).toString()).toBe('image bytes');
  expect(result.current.step).toBe('accepted');
});

test.each(REPORT_RECIPIENTS)(
  'restores the $id dropdown selection from encrypted recipients',
  async (recipient) => {
    const input = draft();
    input.fields.recipients = [recipient.email];
    await saveReportDraft(input);
    const restored = await restoreReportDraft(input.apiUrl);
    expect(restored?.fields.recipients).toEqual([recipient.email]);
    expect(selectedReportRecipient(restored!.fields.recipients)).toEqual(recipient);
  },
);

test('recovers encrypted metadata and photos after temporary cache files are lost', async () => {
  files.set('file:///cache/report-original.jpg', Buffer.from('image bytes'));
  const input = draft();
  input.fields.photos = [
    {
      uri: 'file:///cache/report-original.jpg',
      width: 10,
      height: 10,
      size: 11,
      type: 'image/jpeg',
      capturedAt: '2026-11-19T12:00:00Z',
    },
  ];
  await saveReportDraft(input);
  files.delete('file:///cache/report-original.jpg');
  const restored = await restoreReportDraft(input.apiUrl);
  expect(restored?.fields.note).toBe('private note');
  expect(restored?.fields.photos[0].uri).not.toBe('file:///cache/report-original.jpg');
  expect(files.get(restored!.fields.photos[0].uri).toString()).toBe('image bytes');
  for (const [path, bytes] of files) {
    if (path.includes('/documents/')) expect(bytes.toString()).not.toContain('private note');
  }
});

test.each(['server', 'identity', 'metadata', 'photos'] as const)(
  'retains encrypted data without substituting a photo from another %s',
  async (mismatch) => {
    const uri = 'file:///cache/report-616d1c6c-3780-4eb2-a45d-1d6781990a90.jpg';
    files.set(uri, Buffer.from('image bytes'));
    const input = draft();
    input.fields.categoryId = 'dev-environmental';
    input.fields.recipients = ['private@example.test'];
    input.fields.photos = [
      {
        uri,
        width: 10,
        height: 10,
        size: 11,
        type: 'image/jpeg',
        capturedAt: '2026-11-19T12:00:00Z',
      },
    ];
    const options = await loadReportOptions(input.apiUrl, new AbortController().signal);
    const prepared = prepareReport('616d1c6c-3780-4eb2-a45d-1d6781990a90', input.fields, options);
    await saveReportDraft({
      ...input,
      options,
      identity: prepared.metadata.client_submission_id,
      prepared,
      attempted: true,
    });
    await expect(recoverReportPhotos(input.apiUrl, prepared)).resolves.toBe(prepared);
    files.delete(uri);
    const changed = {
      metadata: {
        ...prepared.metadata,
        ...(mismatch === 'identity'
          ? { client_submission_id: '616d1c6c-3780-4eb2-a45d-1d6781990a92' }
          : {}),
        ...(mismatch === 'metadata' ? { custom_recipients: ['other@example.test'] } : {}),
      },
      photos: mismatch === 'photos' ? [{ ...prepared.photos[0], width: 20 }] : prepared.photos,
    };
    await expect(
      recoverReportPhotos(
        mismatch === 'server' ? 'https://other.example.test/api/v1' : input.apiUrl,
        changed,
      ),
    ).rejects.toMatchObject({ code: 'STORAGE' });
    expect([...files.keys()].filter((path: string) => path.startsWith('file:///cache/'))).toEqual(
      [],
    );
    expect([...files.keys()].some((path: string) => path.endsWith('.bin'))).toBe(true);
  },
);

test('recovers the previous complete snapshot after an interrupted replacement', async () => {
  await saveReportDraft(draft('previous'));
  await saveReportDraft(draft('latest'));
  const slot = [...files.keys()].find((path: string) => path.endsWith('b.bin'));
  files.set(slot, Buffer.from('interrupted write'));
  const restored = await restoreReportDraft(draft().apiUrl);
  expect(restored?.fields.note).toBe('previous');
});

test('retains inaccessible data when its key or server context is unavailable', async () => {
  await saveReportDraft(draft());
  await expect(restoreReportDraft('https://other.example.test/api/v1')).rejects.toMatchObject({
    code: 'CONFIGURATION',
  });
  values.clear();
  await expect(restoreReportDraft(draft().apiUrl)).rejects.toMatchObject({ code: 'STORAGE' });
  expect(files.size).toBeGreaterThan(0);
  await clearReportDraft();
  expect(files.size).toBe(0);
});

test('keeps a durable receipt and removes previous private snapshots after acceptance', async () => {
  await saveReportDraft(draft('pending private note'));
  const accepted = draft('');
  accepted.identity = '616d1c6c-3780-4eb2-a45d-1d6781990a90';
  accepted.attempted = true;
  accepted.receipt = {
    client_submission_id: accepted.identity,
    observation_id: '616d1c6c-3780-4eb2-a45d-1d6781990a91',
    status: 'accepted',
    accepted_at: '2026-11-19T12:00:00Z',
  };
  await saveReportDraft(accepted);
  expect([...files.keys()].filter((path: string) => path.endsWith('.bin'))).toHaveLength(1);
  const restored = await restoreReportDraft(accepted.apiUrl);
  expect(restored?.receipt).toEqual(accepted.receipt);
  expect(restored?.fields.photos).toEqual([]);
  expect(restored?.fields.note).toBe('');
});

test('removes plaintext photo copies left by an earlier process before restoring', async () => {
  const stale = 'file:///cache/report-5e8a10fa-1761-4f02-b5d0-4146ab994fb5.jpg';
  const unrelated = 'file:///cache/ImagePicker/other.jpeg';
  files.set(stale, Buffer.from('stale image bytes'));
  files.set(unrelated, Buffer.from('not a report copy'));
  files.set('file:///cache/report-1aae94c4-e02c-48b8-98c8-2e7acba1f868.jpg', Buffer.from('image'));
  const input = draft();
  input.fields.photos = [
    {
      uri: 'file:///cache/report-1aae94c4-e02c-48b8-98c8-2e7acba1f868.jpg',
      width: 10,
      height: 10,
      size: 5,
      type: 'image/jpeg',
      capturedAt: '2026-11-19T12:00:00Z',
    },
  ];
  await saveReportDraft(input);
  const restored = await restoreReportDraft(input.apiUrl);
  const reportCopies = [...files.keys()].filter((key) => /\/cache\/report-/.test(key));
  expect(reportCopies).toEqual([restored!.fields.photos[0].uri]);
  expect(files.has(stale)).toBe(false);
  expect(files.has(unrelated)).toBe(true);
});

test('removes orphaned plaintext photo copies even when no draft was saved', async () => {
  const stale = 'file:///cache/report-5e8a10fa-1761-4f02-b5d0-4146ab994fb5.jpg';
  files.set(stale, Buffer.from('stale image bytes'));
  await expect(restoreReportDraft('https://api.example.test/api/v1')).resolves.toBeUndefined();
  expect(files.has(stale)).toBe(false);
});
